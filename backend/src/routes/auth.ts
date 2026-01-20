import express from 'express'

import {
  generateToken,
  getGitHubAuthUrl,
  exchangeGitHubCode,
  getGitHubUser,
  verifyToken,
} from '../auth'
import { connectToDatabase } from '../db'
import type { User } from '../types'

const router = express.Router()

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
  const state = Math.random().toString(36).substring(7)
  const authUrl = getGitHubAuthUrl(state)
  res.redirect(authUrl)
})

// GitHub OAuth callback
router.get('/github/callback', async (req, res) => {
  const { code } = req.query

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
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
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
  res.clearCookie('auth_token')
  res.json({ success: true })
})

export default router
