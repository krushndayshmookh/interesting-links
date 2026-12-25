// Everything about "is this request signed in" lives in this file. To swap the shared
// password for another login system (OIDC, ...), replace getSessionUser() (and the
// login route in routes/auth.ts); the rest of the app only uses getSessionUser/requireAuth.
import 'dotenv/config'
import crypto from 'crypto'
import type { CookieOptions, NextFunction, Request, Response } from 'express'
import jwt from 'jsonwebtoken'

export interface SessionUser {
  _id: string
  username: string
}

const isProduction = process.env.NODE_ENV === 'production'
const DEV_JWT_SECRET = 'dev-secret-change-in-production'
const JWT_SECRET = process.env.JWT_SECRET || DEV_JWT_SECRET
const LINKS_PASSWORD = process.env.LINKS_PASSWORD || ''
const PLACEHOLDERS = [DEV_JWT_SECRET, 'your-secure-random-secret-here', 'CHANGE_ME']
const COOKIE = 'auth_token'
const SESSION_DAYS = 30

// Refuse to run in production without real secrets: anyone could forge a login cookie
// or sign in with an empty password.
if (isProduction) {
  if (JWT_SECRET.length < 32 || PLACEHOLDERS.includes(JWT_SECRET)) {
    throw new Error('JWT_SECRET must be a private random value (32+ characters) when NODE_ENV=production')
  }
  if (LINKS_PASSWORD.length < 8 || PLACEHOLDERS.includes(LINKS_PASSWORD)) {
    throw new Error('LINKS_PASSWORD must be set (8+ characters) when NODE_ENV=production')
  }
}

// There is exactly one account: the owner of the site.
export const OWNER: SessionUser = {
  _id: 'owner',
  username: (process.env.OWNER_NAME || '').trim() || 'Krushn',
}

const cookieOptions: CookieOptions = {
  httpOnly: true,
  secure: isProduction,
  sameSite: 'lax',
  path: '/',
}

/** The one place that decides whether a request is signed in. */
export function getSessionUser(req: Request): SessionUser | null {
  const token: unknown = (req.cookies as Record<string, unknown> | undefined)?.[COOKIE]
  if (typeof token !== 'string' || token === '') return null
  try {
    const payload = jwt.verify(token, JWT_SECRET, { algorithms: ['HS256'] })
    if (typeof payload === 'object' && payload.sub === OWNER._id) return OWNER
  } catch {
    // invalid or expired
  }
  return null
}

export function requireAuth(req: Request, res: Response, next: NextFunction) {
  const user = getSessionUser(req)
  if (!user) {
    res.status(401).json({ error: 'Sign in to do that.' })
    return
  }
  res.locals.user = user
  next()
}

export function startSession(res: Response): SessionUser {
  const token = jwt.sign({ sub: OWNER._id }, JWT_SECRET, {
    algorithm: 'HS256',
    expiresIn: `${SESSION_DAYS}d`,
  })
  res.cookie(COOKIE, token, { ...cookieOptions, maxAge: SESSION_DAYS * 24 * 60 * 60 * 1000 })
  return OWNER
}

export function endSession(res: Response) {
  res.clearCookie(COOKIE, cookieOptions)
}

export function passwordLoginConfigured(): boolean {
  return LINKS_PASSWORD.length >= 8
}

/** Constant-time comparison (both sides hashed first, so length does not leak either). */
export function passwordMatches(candidate: string): boolean {
  if (!passwordLoginConfigured()) return false
  const a = crypto.createHash('sha256').update(candidate, 'utf8').digest()
  const b = crypto.createHash('sha256').update(LINKS_PASSWORD, 'utf8').digest()
  return crypto.timingSafeEqual(a, b)
}
