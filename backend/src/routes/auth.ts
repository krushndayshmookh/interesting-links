import express, { type Request } from 'express'
import net from 'net'
import { z } from 'zod'

import { createCentralLogin } from '../central-login'
import {
  endSession,
  getSessionUser,
  passwordLoginConfigured,
  passwordMatches,
  startSession,
} from '../session'

const router = express.Router()

// Sign-in at the central login server. Only Krushn's account is allowed there, so whoever
// comes back is the owner.
const central = createCentralLogin({ onSignIn: (_req, res) => startSession(res) })
router.get('/login', central.login)
router.get('/callback', central.callback)
router.get('/status', (_req, res) => {
  res.set('Cache-Control', 'no-store')
  res.json({ central: central.enabled })
})

// ---- failed-attempt limiter (in memory: one replica, resets on restart) ----
const WINDOW_MS = 15 * 60 * 1000
const MAX_FAILURES_PER_IP = 5
const MAX_FAILURES_GLOBAL = 100
const failuresByIp = new Map<string, number[]>()
let globalFailures: number[] = []

function clientIp(req: Request): string {
  // Behind the Cloudflare tunnel the visitor address is in cf-connecting-ip; otherwise
  // use what the proxy reports (app.set('trust proxy', 1)).
  const cf = req.headers['cf-connecting-ip']
  if (typeof cf === 'string' && net.isIP(cf.trim())) return cf.trim()
  return req.ip || 'unknown'
}

function recent(times: number[], now: number): number[] {
  return times.filter((t) => now - t < WINDOW_MS)
}

/** Seconds until another attempt is allowed, or 0. */
function lockedFor(ip: string, now: number): number {
  globalFailures = recent(globalFailures, now)
  const mine = recent(failuresByIp.get(ip) ?? [], now)
  if (mine.length) failuresByIp.set(ip, mine)
  else failuresByIp.delete(ip)
  let until = 0
  if (mine.length >= MAX_FAILURES_PER_IP) until = Math.max(until, mine[0]! + WINDOW_MS)
  if (globalFailures.length >= MAX_FAILURES_GLOBAL) until = Math.max(until, globalFailures[0]! + WINDOW_MS)
  return until > now ? Math.ceil((until - now) / 1000) : 0
}

function recordFailure(ip: string, now: number) {
  if (failuresByIp.size > 5000) {
    for (const [key, times] of failuresByIp) {
      if (recent(times, now).length === 0) failuresByIp.delete(key)
    }
    if (failuresByIp.size > 5000) failuresByIp.clear()
  }
  failuresByIp.set(ip, [...(failuresByIp.get(ip) ?? []), now])
  globalFailures.push(now)
}

const loginSchema = z.object({ password: z.string().min(1).max(200) })

router.get('/me', (req, res) => {
  res.set('Cache-Control', 'no-store')
  res.json({ user: getSessionUser(req) })
})

router.post('/login', (req, res) => {
  res.set('Cache-Control', 'no-store')
  if (!passwordLoginConfigured()) {
    return res.status(503).json({ error: 'Sign-in is not set up on this server.' })
  }
  const parsed = loginSchema.safeParse(req.body)
  if (!parsed.success) {
    return res.status(400).json({ error: 'Enter the password.' })
  }
  const ip = clientIp(req)
  const now = Date.now()
  const wait = lockedFor(ip, now)
  if (wait > 0) {
    res.set('Retry-After', String(wait))
    return res.status(429).json({
      error: `Too many wrong attempts. Try again in ${Math.ceil(wait / 60)} min.`,
      retryAfterSeconds: wait,
    })
  }
  if (!passwordMatches(parsed.data.password)) {
    recordFailure(ip, now)
    console.warn(`Failed sign-in from ${ip}`)
    return res.status(401).json({ error: 'That password is not right.' })
  }
  failuresByIp.delete(ip)
  res.json({ user: startSession(res) })
})

router.post('/logout', (_req, res) => {
  endSession(res)
  res.json({ success: true })
})

export default router
