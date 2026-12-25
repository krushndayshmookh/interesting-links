import jwt from 'jsonwebtoken'
import type { JWTPayload, User } from './types'

const DEV_JWT_SECRET = 'dev-secret-change-in-production'
const JWT_SECRET = process.env.JWT_SECRET || DEV_JWT_SECRET

// Refuse to run in production with a missing or publicly known signing secret:
// anyone could forge a login cookie.
if (
  process.env.NODE_ENV === 'production' &&
  (JWT_SECRET === DEV_JWT_SECRET ||
    JWT_SECRET === 'your-secure-random-secret-here')
) {
  throw new Error(
    'JWT_SECRET must be set to a private random value when NODE_ENV=production',
  )
}

// Comma separated GitHub usernames allowed to log in. Empty = any GitHub user.
const ALLOWED_GITHUB_LOGINS = (process.env.ALLOWED_GITHUB_LOGINS || '')
  .split(',')
  .map((login) => login.trim().toLowerCase())
  .filter(Boolean)

export function isGitHubLoginAllowed(login: string): boolean {
  if (ALLOWED_GITHUB_LOGINS.length === 0) return true
  return ALLOWED_GITHUB_LOGINS.includes(login.toLowerCase())
}
const GITHUB_CLIENT_ID = process.env.GITHUB_CLIENT_ID || ''
const GITHUB_CLIENT_SECRET = process.env.GITHUB_CLIENT_SECRET || ''
const GITHUB_CALLBACK_URL =
  process.env.GITHUB_CALLBACK_URL ||
  'http://localhost:4000/api/auth/github/callback'

export function generateToken(payload: JWTPayload): string {
  return jwt.sign(payload, JWT_SECRET, { expiresIn: '7d' })
}

export function verifyToken(token: string): JWTPayload | null {
  try {
    return jwt.verify(token, JWT_SECRET) as JWTPayload
  } catch {
    return null
  }
}

export function getGitHubAuthUrl(state: string): string {
  const params = new URLSearchParams({
    client_id: GITHUB_CLIENT_ID,
    redirect_uri: GITHUB_CALLBACK_URL,
    scope: 'read:user',
    state,
  })
  return `https://github.com/login/oauth/authorize?${params}`
}

export async function exchangeGitHubCode(
  code: string,
): Promise<{ access_token: string } | null> {
  try {
    const response = await fetch(
      'https://github.com/login/oauth/access_token',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify({
          client_id: GITHUB_CLIENT_ID,
          client_secret: GITHUB_CLIENT_SECRET,
          code,
        }),
      },
    )

    const data = (await response.json()) as { access_token: string }
    return data.access_token ? data : null
  } catch {
    return null
  }
}

export async function getGitHubUser(
  accessToken: string,
): Promise<{ id: number; login: string; avatar_url?: string } | null> {
  try {
    const response = await fetch('https://api.github.com/user', {
      headers: {
        Authorization: `Bearer ${accessToken}`,
        Accept: 'application/json',
      },
    })

    if (!response.ok) return null
    
    const result = (await response.json()) as {
      id: number
      login: string
      avatar_url?: string
    }
    return result
  } catch {
    return null
  }
}
