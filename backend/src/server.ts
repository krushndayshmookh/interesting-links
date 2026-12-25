import cookieParser from 'cookie-parser'
import cors from 'cors'
import dotenv from 'dotenv'
import express from 'express'
import morgan from 'morgan'
import path from 'path'

import { initializeDatabase, pingDatabase } from './db'

import authRouter from './routes/auth'
import linksRouter from './routes/links'
import topicsRouter from './routes/topics'

dotenv.config()

// console.info('Environment:', {
//   ...process.env,
// })

const PORT = Number(process.env.PORT ?? 4000)
const HOST = process.env.HOST ?? '0.0.0.0'
const FRONTEND_ORIGIN = process.env.FRONTEND_ORIGIN ?? 'http://localhost:9000'
const FRONTEND_DIR =
  process.env.FRONTEND_DIR ?? path.join(__dirname, '../../frontend/dist/spa')

export function createServer() {
  const app = express()

  // Behind a TLS-terminating reverse proxy (Traefik, Vercel): trust the first hop
  // so req.secure / req.ip reflect the original request.
  app.set('trust proxy', 1)
  app.disable('x-powered-by')

  app.use(
    cors({
      origin: FRONTEND_ORIGIN,
      credentials: true,
    }),
  )
  app.use(express.json())
  app.use(cookieParser())
  app.use(morgan(process.env.NODE_ENV === 'production' ? 'tiny' : 'dev'))

  app.get('/api/health', async (_req, res) => {
    try {
      await pingDatabase()
      res.json({ status: 'ok' })
    } catch (error) {
      console.error('Health check failed:', (error as Error).message)
      res.status(503).json({ status: 'error', error: 'database unavailable' })
    }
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

  app.listen(PORT, HOST, () => {
    console.log(`Backend listening on http://${HOST}:${PORT}`)
  })
}

export default app
