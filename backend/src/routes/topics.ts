import express from 'express'
import { connectToDatabase } from '../db'
import type { Topic } from '../types'

const router = express.Router()

router.get('/', async (_req, res) => {
  try {
    const db = await connectToDatabase()
    const topics = await db.collection<Topic>('topics').find({}).toArray()
    res.json({ topics })
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch topics' })
  }
})

export default router
