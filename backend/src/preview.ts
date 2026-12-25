// Fetch the <title> of a page the owner is about to save. The URL comes from the
// browser, so this is guarded against SSRF: http(s) on the default ports only, every
// resolved address must be public (checked at connect time, so DNS rebinding and
// redirects cannot reach private, loopback or link-local addresses), a hard timeout and
// a size cap.
import dns from 'dns'
import http from 'http'
import https from 'https'
import net from 'net'

const TIMEOUT_MS = 4000
const MAX_BYTES = 256 * 1024
const MAX_REDIRECTS = 3

const blocked = new net.BlockList()
const V4: Array<[string, number]> = [
  ['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8],
  ['169.254.0.0', 16], ['172.16.0.0', 12], ['192.0.0.0', 24], ['192.0.2.0', 24],
  ['192.168.0.0', 16], ['198.18.0.0', 15], ['198.51.100.0', 24], ['203.0.113.0', 24],
  ['224.0.0.0', 4], ['240.0.0.0', 4],
]
const V6: Array<[string, number]> = [
  ['::', 128], ['::1', 128], ['64:ff9b::', 96], ['100::', 64],
  ['2001:db8::', 32], ['fc00::', 7], ['fe80::', 10], ['ff00::', 8],
]
for (const [address, prefix] of V4) blocked.addSubnet(address, prefix, 'ipv4')
for (const [address, prefix] of V6) blocked.addSubnet(address, prefix, 'ipv6')

export function isBlockedAddress(address: string): boolean {
  const family = net.isIP(address)
  if (family === 4) return blocked.check(address, 'ipv4')
  if (family === 6) return blocked.check(address, 'ipv6')
  return true
}

export class PreviewError extends Error {}

function checkTarget(target: URL) {
  if (target.protocol !== 'http:' && target.protocol !== 'https:') throw new PreviewError('scheme')
  if (target.username || target.password) throw new PreviewError('credentials')
  if (target.port !== '') throw new PreviewError('port')
  const host = target.hostname.replace(/^\[|\]$/g, '').toLowerCase()
  if (net.isIP(host)) {
    if (isBlockedAddress(host)) throw new PreviewError('address')
    return
  }
  if (!host.includes('.') || /(^|\.)(localhost|local|internal|lan|home|svc|cluster\.local)\.?$/.test(host)) {
    throw new PreviewError('host')
  }
}

// Used for the actual connection, so the address that was checked is the address used.
const guardedLookup: net.LookupFunction = (hostname, options, callback) => {
  dns.lookup(hostname, { all: true }, (err, addresses) => {
    if (err) return callback(err, '', 0)
    if (addresses.length === 0 || addresses.some((a) => isBlockedAddress(a.address))) {
      return callback(new PreviewError('address') as NodeJS.ErrnoException, '', 0)
    }
    if ((options as dns.LookupOptions).all) return callback(null, addresses)
    callback(null, addresses[0]!.address, addresses[0]!.family)
  })
}

type Hop = { redirect: string } | { html: string }

function fetchOnce(target: URL, deadline: number): Promise<Hop> {
  return new Promise<Hop>((resolve, reject) => {
    const remaining = deadline - Date.now()
    if (remaining <= 0) return reject(new PreviewError('timeout'))
    const mod = target.protocol === 'https:' ? https : http
    const req = mod.request(
      target,
      {
        method: 'GET',
        agent: false,
        lookup: guardedLookup,
        headers: {
          'user-agent': 'Mozilla/5.0 (compatible; link-title-fetcher/1.0)',
          accept: 'text/html,application/xhtml+xml',
          'accept-language': 'en',
          'accept-encoding': 'identity',
        },
      },
      (res) => {
        const status = res.statusCode ?? 0
        const location = res.headers.location
        if (status >= 300 && status < 400 && location) {
          res.destroy()
          return resolve({ redirect: location })
        }
        const type = String(res.headers['content-type'] ?? '')
        if (status !== 200 || !/text\/html|application\/xhtml/i.test(type)) {
          res.destroy()
          return reject(new PreviewError(`status ${status}`))
        }
        const chunks: Buffer[] = []
        let size = 0
        let done = false
        const finish = () => {
          if (done) return
          done = true
          res.destroy()
          resolve({ html: Buffer.concat(chunks).subarray(0, MAX_BYTES).toString('utf8') })
        }
        res.on('data', (chunk: Buffer) => {
          chunks.push(chunk)
          size += chunk.length
          if (size >= MAX_BYTES || /<\/head>/i.test(chunk.toString('latin1'))) finish()
        })
        res.on('end', finish)
        res.on('error', (e) => (done ? undefined : reject(e)))
      },
    )
    const timer = setTimeout(() => req.destroy(new PreviewError('timeout')), remaining)
    req.on('error', (e) => {
      clearTimeout(timer)
      reject(e)
    })
    req.on('close', () => clearTimeout(timer))
    req.end()
  })
}

const ENTITIES: Record<string, string> = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', ndash: '–', mdash: '—',
  hellip: '…', rsquo: '’', lsquo: '‘', rdquo: '”', ldquo: '“', middot: '·', bull: '•', raquo: '»', laquo: '«',
}

function clean(text: string, max: number): string {
  return text
    .replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (whole, code: string) => {
      if (code[0] === '#') {
        const n = code[1]!.toLowerCase() === 'x' ? parseInt(code.slice(2), 16) : parseInt(code.slice(1), 10)
        return n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : ''
      }
      return ENTITIES[code.toLowerCase()] ?? whole
    })
    .replace(/[\u0000-\u001f\u007f]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, max)
}

function metaContent(html: string, key: string): string {
  for (const tag of html.match(/<meta\b[^>]*>/gi) ?? []) {
    const name = /\b(?:property|name)\s*=\s*["']?([^"'\s>]+)/i.exec(tag)?.[1]
    if (name?.toLowerCase() !== key) continue
    const content = /\bcontent\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i.exec(tag)
    const value = content?.[1] ?? content?.[2] ?? content?.[3]
    if (value) return value
  }
  return ''
}

export async function fetchPagePreview(rawUrl: string): Promise<{ title: string; description: string }> {
  const deadline = Date.now() + TIMEOUT_MS
  let target = new URL(rawUrl)
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    checkTarget(target)
    const result = await fetchOnce(target, deadline)
    if ('redirect' in result) {
      target = new URL(result.redirect, target)
      continue
    }
    const html = result.html
    const title = metaContent(html, 'og:title') || /<title[^>]*>([\s\S]*?)<\/title>/i.exec(html)?.[1] || ''
    const description = metaContent(html, 'og:description') || metaContent(html, 'description')
    return { title: clean(title, 200), description: clean(description, 300) }
  }
  throw new PreviewError('too many redirects')
}
