import { MongoClient, Db } from 'mongodb'
import dotenv from 'dotenv'

dotenv.config()

const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017'
const DB_NAME = process.env.MONGODB_DB_NAME || 'interesting-links'

// Always offered when adding a link, even when no link uses them yet.
export const DEFAULT_TOPICS = ['Frontend', 'Backend', 'Dev Tools', 'Learning', 'Other']

let cachedClient: MongoClient | null = null
let cachedDb: Db | null = null
let connecting: Promise<Db> | null = null

export async function connectToDatabase(): Promise<Db> {
  if (cachedDb && cachedClient) {
    return cachedDb
  }

  // Share one in-flight connection attempt between concurrent callers.
  if (!connecting) {
    connecting = MongoClient.connect(MONGODB_URI, {
      serverSelectionTimeoutMS: 5000,
    })
      .then((client) => {
        cachedClient = client
        cachedDb = client.db(DB_NAME)
        return cachedDb
      })
      .finally(() => {
        connecting = null
      })
  }

  return connecting
}

// Used by /api/health: rejects when the database cannot be reached.
export async function pingDatabase(): Promise<void> {
  const db = await connectToDatabase()
  await db.command({ ping: 1 })
}

export async function initializeDatabase() {
  const db = await connectToDatabase()

  // Create indexes
  await db.collection('links').createIndex({ createdAt: -1 })
  await db.collection('links').createIndex({ url: 1 })
  await db.collection('links').createIndex({ 'topics.name': 1 })

  // Seed topics if they don't exist
  const topicsCount = await db.collection('topics').countDocuments()
  if (topicsCount === 0) {
    await db
      .collection('topics')
      .insertMany(DEFAULT_TOPICS.map((name) => ({ name })))
  }

  return db
}
