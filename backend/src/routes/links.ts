import express from 'express'
import { connectToDatabase } from '../db'
import type { Topic, User, Link } from '../types'
import { z } from 'zod'
import { authMiddleware, type AuthRequest } from '../middleware'

const createLinkSchema = z.object({
  // http(s) only: the frontend renders this as an <a href>, so javascript:/data:
  // URLs would be stored XSS.
  url: z
    .string()
    .max(2000)
    .url()
    .refine((value) => /^https?:\/\//i.test(value), {
      message: 'Only http and https URLs are allowed',
    }),
  title: z.string().min(1).max(200),
  description: z.string().max(500).optional(),
  topics: z.array(z.object({ name: z.string().max(100) })).max(20),
})

const router = express.Router()

// Get links with optional filters
router.get('/', async (req, res) => {
  try {
    const { userId, topicId } = req.query
    const db = await connectToDatabase()

    const filter: any = {}
    if (userId && typeof userId === 'string') {
      filter.user = userId
    }
    if (topicId && typeof topicId === 'string') {
      filter['topics._id'] = topicId
    }

    const links = await db
      .collection<Link>('links')
      .find(filter)
      .sort({ createdAt: -1 })
      .limit(100)
      .toArray()

    const linksWithId = links.map((link) => ({
      id: String(link._id),
      url: link.url,
      title: link.title,
      description: link.description,
      user: link.user,
      topics: link.topics,
      createdAt: link.createdAt.toISOString(),
    }))

    res.json({ links: linksWithId })
  } catch (error) {
    console.error('Fetch links error:', error)
    res.status(500).json({ error: 'Failed to fetch links' })
  }
})

// Create link (requires auth)
router.post('/', authMiddleware, async (req: AuthRequest, res) => {
  try {
    const validatedData = createLinkSchema.parse(req.body)
    const db = await connectToDatabase()

    const newLink: Link = {
      ...validatedData,
      user: req.user!._id,
      createdAt: new Date(),
    }

    const result = await db.collection<Link>('links').insertOne(newLink)

    res.status(201).json({
      link: {
        id: String(result.insertedId),
        ...newLink,
        createdAt: newLink.createdAt.toISOString(),
      },
    })
  } catch (error) {
    if (error instanceof z.ZodError) {
      return res
        .status(400)
        .json({ error: 'Invalid link data', details: error.errors })
    }
    console.error('Create link error:', error)
    res.status(500).json({ error: 'Failed to create link' })
  }
})

export default router
