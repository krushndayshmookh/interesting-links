import 'dotenv/config'
import cookieParser from 'cookie-parser'
import cors from 'cors'
import express, { type NextFunction, type Request, type Response } from 'express'
import morgan from 'morgan'
import path from 'path'

import { initializeDatabase, pingDatabase } from './db'
import authRouter from './routes/auth'
import linksRouter from './routes/links'
import topicsRouter from './routes/topics'

const PORT = Number(process.env.PORT ?? 4000)
const HOST = process.env.HOST ?? '0.0.0.0'
const FRONTEND_ORIGIN = process.env.FRONTEND_ORIGIN ?? 'http://localhost:9000'
const FRONTEND_DIR = process.env.FRONTEND_DIR ?? path.join(__dirname, '../../frontend/dist/spa')

export function createServer() {
  const app = express()

  // Behind a TLS-terminating reverse proxy (Traefik): trust the first hop so
  // req.secure / req.ip reflect the original request.
  app.set('trust proxy', 1)
  app.disable('x-powered-by')

  app.use((_req, res, next) => {
    res.set({
      'X-Content-Type-Options': 'nosniff',
      'X-Frame-Options': 'DENY',
      'Referrer-Policy': 'strict-origin-when-cross-origin',
    })
    next()
  })
  app.use(cors({ origin: FRONTEND_ORIGIN, credentials: true }))
  app.use(express.json({ limit: '32kb' }))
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

  // Unknown API paths are JSON 404s, never the SPA.
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'Not found' })
  })

  // Prebuilt SPA (Quasar output). Hashed assets can be cached for good; index.html not.
  app.use(
    express.static(FRONTEND_DIR, {
      setHeaders(res, filePath) {
        if (/[\\/]assets[\\/]/.test(filePath)) {
          res.setHeader('Cache-Control', 'public, max-age=31536000, immutable')
        } else {
          res.setHeader('Cache-Control', 'no-cache')
        }
      },
    }),
  )
  app.get('*', (_req, res) => {
    res.set('Cache-Control', 'no-cache')
    res.sendFile(path.join(FRONTEND_DIR, 'index.html'))
  })

  // Malformed JSON bodies and anything unexpected: JSON, no stack traces.
  app.use((err: Error & { status?: number }, req: Request, res: Response, _next: NextFunction) => {
    const status = err.status && err.status >= 400 && err.status < 500 ? err.status : 500
    if (status === 500) console.error('Unhandled error:', err)
    if (req.path.startsWith('/api')) res.status(status).json({ error: status === 500 ? 'Server error' : 'Bad request' })
    else res.status(status).send(status === 500 ? 'Server error' : 'Bad request')
  })

  return app
}

const app = createServer()

initializeDatabase()
  .then(() => console.log('Database initialized'))
  .catch((err) => console.error('Database initialization failed:', (err as Error).message))

app.listen(PORT, HOST, () => {
  console.log(`Backend listening on http://${HOST}:${PORT}`)
})

export default app
