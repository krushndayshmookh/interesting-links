import cookieParser from 'cookie-parser'
import cors from 'cors'
import dotenv from 'dotenv'
import express from 'express'
import morgan from 'morgan'
import path from 'path'

import { initializeDatabase } from './db'

import authRouter from './routes/auth'
import linksRouter from './routes/links'
import topicsRouter from './routes/topics'

dotenv.config()

// console.info('Environment:', {
//   ...process.env,
// })

const PORT = Number(process.env.PORT ?? 4000)
const FRONTEND_ORIGIN = process.env.FRONTEND_ORIGIN ?? 'http://localhost:9000'
const FRONTEND_DIR =
  process.env.FRONTEND_DIR ?? path.join(__dirname, '../../frontend/dist/spa')

export function createServer() {
  const app = express()

  app.use(
    cors({
      origin: FRONTEND_ORIGIN,
      credentials: true,
    }),
  )
  app.use(express.json())
  app.use(cookieParser())
  app.use(morgan('dev'))

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok' })
  })

  app.use('/api/auth', authRouter)
  app.use('/api/links', linksRouter)
  app.use('/api/topics', topicsRouter)

  // Serve prebuilt frontend SPA from Quasar output
  app.use(express.static(FRONTEND_DIR))
  app.get('*', (_req, res) => {
    res.sendFile(path.join(FRONTEND_DIR, 'index.html'))
  })

  return app
}

const app = createServer()

// Initialize database on startup (not in Vercel)
if (!process.env.VERCEL) {
  initializeDatabase()
    .then(() => console.log('Database initialized'))
    .catch((err) => console.error('Database initialization failed:', err))

  app.listen(PORT, () => {
    console.log(`Backend listening on http://localhost:${PORT}`)
  })
}

export default app
