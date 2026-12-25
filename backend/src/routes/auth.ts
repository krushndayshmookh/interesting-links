import crypto from 'crypto'
import express from 'express'

import {
  generateToken,
  getGitHubAuthUrl,
  exchangeGitHubCode,
  getGitHubUser,
  verifyToken,
  isGitHubLoginAllowed,
} from '../auth'
import { connectToDatabase } from '../db'
import type { User } from '../types'

const router = express.Router()

const isProduction = process.env.NODE_ENV === 'production'
const STATE_COOKIE = 'oauth_state'
const cookieBase = {
  httpOnly: true,
  secure: isProduction,
  sameSite: 'lax' as const,
  path: '/',
}

// Get current user from token
router.get('/me', (req, res) => {
  const token = req.cookies.auth_token
  if (!token) {
    return res.json({ user: null })
  }

  const payload = verifyToken(token)
  if (!payload) {
    return res.json({ user: null })
  }

  res.json({ user: payload })
})

// GitHub OAuth login
router.get('/github/login', (_req, res) => {
  // Random state, remembered in a short-lived cookie and compared in the callback
  // (protects the OAuth flow against login CSRF).
  const state = crypto.randomBytes(24).toString('hex')
  res.cookie(STATE_COOKIE, state, { ...cookieBase, maxAge: 10 * 60 * 1000 })
  const authUrl = getGitHubAuthUrl(state)
  res.redirect(authUrl)
})

// GitHub OAuth callback
router.get('/github/callback', async (req, res) => {
  const { code, state } = req.query

  const expectedState = req.cookies[STATE_COOKIE]
  res.clearCookie(STATE_COOKIE, cookieBase)
  if (
    typeof state !== 'string' ||
    typeof expectedState !== 'string' ||
    state.length !== expectedState.length ||
    !crypto.timingSafeEqual(Buffer.from(state), Buffer.from(expectedState))
  ) {
    return res.redirect('/?error=bad_state')
  }

  if (!code || typeof code !== 'string') {
    return res.redirect('/?error=no_code')
  }

  try {
    const tokenData = await exchangeGitHubCode(code)
    if (!tokenData?.access_token) {
      return res.redirect('/?error=no_token')
    }

    const githubUser = await getGitHubUser(tokenData.access_token)
    if (!githubUser) {
      return res.redirect('/?error=no_user')
    }

    if (!isGitHubLoginAllowed(githubUser.login)) {
      console.warn(`Login refused for GitHub user ${githubUser.login}`)
      return res.redirect('/?error=not_allowed')
    }

    const db = await connectToDatabase()
    const usersCollection = db.collection<User>('users')

    let user = await usersCollection.findOne({
      githubId: String(githubUser.id),
    })

    if (!user) {
      const newUser: User = {
        githubId: String(githubUser.id),
        username: githubUser.login,
        avatarUrl: githubUser.avatar_url,
        createdAt: new Date(),
      }
      const result = await usersCollection.insertOne(newUser)
      user = { ...newUser, _id: result.insertedId }
    }

    const token = generateToken({
      _id: String(user._id),
      username: user.username,
    })

    res.cookie('auth_token', token, {
      ...cookieBase,
      maxAge: 7 * 24 * 60 * 60 * 1000, // 7 days
    })

    res.redirect('/')
  } catch (error) {
    console.error('Auth error:', error)
    res.redirect('/?error=auth_failed')
  }
})

// Logout
router.post('/logout', (_req, res) => {
  res.clearCookie('auth_token', cookieBase)
  res.json({ success: true })
})

export default router
