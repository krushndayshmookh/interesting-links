import express from 'express'
import { ObjectId, type Db, type Filter } from 'mongodb'
import { z } from 'zod'

import { connectToDatabase, DEFAULT_TOPICS } from '../db'
import { fetchPagePreview } from '../preview'
import { OWNER, requireAuth } from '../session'
import type { Link, Topic } from '../types'

// http(s) only: the frontend renders this as an <a href>, so javascript:/data: URLs
// would be stored XSS.
const urlSchema = z
  .string()
  .trim()
  .max(2000)
  .url()
  .refine((value) => /^https?:\/\//i.test(value), { message: 'Only http and https URLs are allowed' })

const linkSchema = z.object({
  url: urlSchema,
  title: z.string().trim().min(1).max(200),
  description: z.string().trim().max(500).optional().default(''),
  topics: z
    .array(z.object({ name: z.string().trim().min(1).max(40) }))
    .max(8)
    .optional()
    .default([]),
})

const router = express.Router()

function serialize(link: Link & { _id: ObjectId }) {
  return {
    id: String(link._id),
    url: link.url,
    title: link.title,
    description: link.description ?? '',
    topics: (link.topics ?? []).map((t) => ({ name: t.name })),
    // Single-owner site: every link belongs to the owner.
    user: { username: OWNER.username },
    createdAt: link.createdAt.toISOString(),
    updatedAt: link.updatedAt?.toISOString(),
  }
}

function escapeRegex(text: string) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

function parseId(raw: string | undefined): ObjectId | null {
  return raw && /^[0-9a-f]{24}$/i.test(raw) ? new ObjectId(raw) : null
}

// Use the spelling of an existing topic when only the case differs, drop duplicates and
// remember new topics so they show up as suggestions.
async function normaliseTopics(db: Db, topics: { name: string }[]) {
  const known = await db.collection<Topic>('topics').find({}).limit(500).toArray()
  const byLower = new Map(known.map((t) => [t.name.toLowerCase(), t.name]))
  const out: { name: string }[] = []
  for (const { name } of topics) {
    const canonical = byLower.get(name.toLowerCase())
    if (!canonical) {
      await db.collection<Topic>('topics').insertOne({ name })
      byLower.set(name.toLowerCase(), name)
    }
    const finalName = canonical ?? name
    if (!out.some((t) => t.name === finalName)) out.push({ name: finalName })
  }
  return out
}

// Topics that no link uses any more (a fixed typo, a deleted link) stop being suggested.
async function pruneTopics(db: Db) {
  try {
    const used = (await db.collection<Link>('links').distinct('topics.name')) as string[]
    await db.collection<Topic>('topics').deleteMany({ name: { $nin: [...used, ...DEFAULT_TOPICS] } })
  } catch (error) {
    console.error('Prune topics error:', (error as Error).message)
  }
}

function badRequest(res: express.Response, error: z.ZodError) {
  const first = error.errors[0]
  const field = first?.path[0]
  const message =
    field === 'url' ? 'That does not look like a web address (it should start with http:// or https://).'
    : field === 'title' ? 'Give the link a title (up to 200 characters).'
    : field === 'description' ? 'The note can be up to 500 characters.'
    : field === 'topics' ? 'Use up to 8 topics, each up to 40 characters.'
    : 'Some of the details are not valid.'
  return res.status(400).json({ error: message, details: error.errors })
}

// Public: list links. Optional ?topic=<name> and ?q=<text>.
router.get('/', async (req, res) => {
  try {
    const { topic, q } = req.query
    const db = await connectToDatabase()
    const filter: Filter<Link> = {}
    if (typeof topic === 'string' && topic.trim()) {
      filter['topics.name'] = topic.trim().slice(0, 40)
    }
    if (typeof q === 'string' && q.trim()) {
      const rx = new RegExp(escapeRegex(q.trim().slice(0, 100)), 'i')
      filter.$or = [{ title: rx }, { description: rx }, { url: rx }]
    }
    const links = await db.collection<Link>('links').find(filter).sort({ createdAt: -1 }).limit(1000).toArray()
    res.json({ links: links.map(serialize) })
  } catch (error) {
    console.error('Fetch links error:', error)
    res.status(500).json({ error: 'Failed to fetch links' })
  }
})

// Owner: read the title of a page before saving it.
router.get('/preview', requireAuth, async (req, res) => {
  const parsed = urlSchema.safeParse(req.query.url)
  if (!parsed.success) return res.status(400).json({ error: 'Not a web address.' })
  try {
    res.json(await fetchPagePreview(parsed.data))
  } catch (error) {
    // Expected for many pages (blocked, slow, not HTML): the owner types the title.
    res.status(422).json({ error: 'Could not read that page.', reason: (error as Error).message.slice(0, 60) })
  }
})

router.post('/', requireAuth, async (req, res) => {
  const parsed = linkSchema.safeParse(req.body)
  if (!parsed.success) return badRequest(res, parsed.error)
  try {
    const db = await connectToDatabase()
    const existing = await db.collection<Link>('links').findOne({ url: parsed.data.url })
    if (existing) {
      return res.status(409).json({ error: `You already saved this link as "${existing.title}".`, id: String(existing._id) })
    }
    const link: Link = {
      ...parsed.data,
      topics: await normaliseTopics(db, parsed.data.topics),
      createdAt: new Date(),
    }
    const result = await db.collection<Link>('links').insertOne(link)
    res.status(201).json({ link: serialize({ ...link, _id: result.insertedId }) })
  } catch (error) {
    console.error('Create link error:', error)
    res.status(500).json({ error: 'Failed to save the link' })
  }
})

router.put('/:id', requireAuth, async (req, res) => {
  const id = parseId(req.params.id)
  if (!id) return res.status(404).json({ error: 'Link not found' })
  const parsed = linkSchema.safeParse(req.body)
  if (!parsed.success) return badRequest(res, parsed.error)
  try {
    const db = await connectToDatabase()
    const updated = await db.collection<Link>('links').findOneAndUpdate(
      { _id: id },
      {
        $set: {
          ...parsed.data,
          topics: await normaliseTopics(db, parsed.data.topics),
          updatedAt: new Date(),
        },
      },
      { returnDocument: 'after' },
    )
    if (!updated) return res.status(404).json({ error: 'Link not found' })
    await pruneTopics(db)
    res.json({ link: serialize(updated) })
  } catch (error) {
    console.error('Update link error:', error)
    res.status(500).json({ error: 'Failed to save the link' })
  }
})

router.delete('/:id', requireAuth, async (req, res) => {
  const id = parseId(req.params.id)
  if (!id) return res.status(404).json({ error: 'Link not found' })
  try {
    const db = await connectToDatabase()
    const result = await db.collection<Link>('links').deleteOne({ _id: id })
    if (result.deletedCount === 0) return res.status(404).json({ error: 'Link not found' })
    await pruneTopics(db)
    res.json({ success: true })
  } catch (error) {
    console.error('Delete link error:', error)
    res.status(500).json({ error: 'Failed to delete the link' })
  }
})

export default router
