import { Router } from 'express'
import { rateLimit } from 'express-rate-limit'
import { randomBytes } from 'node:crypto'
import { db } from '../db.js'
import { buildGoogleAuthorizationUrl, exchangeGoogleCode, getGoogleOAuthConfig, verifyGoogleIdToken } from '../googleOAuth.js'
import {
  hashPassword,
  comparePassword,
  generateToken,
  setSessionCookie,
  clearSessionCookie,
  requireAuth
} from '../auth.js'

const router = Router()
const loginLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 10, standardHeaders: 'draft-8', legacyHeaders: false })
const registerLimiter = rateLimit({ windowMs: 60 * 60 * 1000, limit: 5, standardHeaders: 'draft-8', legacyHeaders: false })
const guestLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 10, standardHeaders: 'draft-8', legacyHeaders: false })
const pendingGoogleLogins = new Map()
const googleSignInRedirect = () => {
  const cfg = getGoogleOAuthConfig()
  return cfg.signInRedirectUri || 'http://localhost:5000/api/auth/google/callback'
}
const frontendUrl = () => (process.env.FRONTEND_URL || 'http://localhost:5174').trim().replace(/^["']|["']$/g, '').replace(/\/$/, '')

// Simple email format check
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

/**
 * POST /api/auth/register
 * POST /api/auth/signup
 * Body: { email, password, name? | username?, accountPurpose }
 */
async function handleRegister(req, res) {
  try {
    const { email, password, name, username, accountPurpose } = req.body || {}

    if (!email || !EMAIL_REGEX.test(email.trim())) {
      return res.status(400).json({
        error: 'ValidationError',
        message: 'A valid email address is required.'
      })
    }

    if (!password || typeof password !== 'string' || password.length < 12 || Buffer.byteLength(password, 'utf8') > 72) {
      return res.status(400).json({
        error: 'ValidationError',
        message: 'Password must be at least 12 characters and no more than 72 UTF-8 bytes.'
      })
    }

    if (!['study_tracking', 'project_management'].includes(accountPurpose)) {
      return res.status(400).json({
        error: 'ValidationError',
        message: 'Choose study tracking or project management.'
      })
    }

    const existingUser = db.findUserByEmail(email)
    if (existingUser) {
      return res.status(409).json({
        error: 'Conflict',
        message: 'An account with this email address already exists.'
      })
    }

    const passwordHash = await hashPassword(password)
    const newUser = db.createUser({
      email,
      passwordHash,
      name: name ?? username,
      accountPurpose
    })

    const token = generateToken({
      id: newUser.id,
      email: newUser.email,
      name: newUser.name
    })
    setSessionCookie(res, token)

    return res.status(201).json({
      success: true,
      message: 'User registered successfully.',
      token,
      user: {
        id: newUser.id,
        email: newUser.email,
        name: newUser.name,
        accountPurpose: newUser.accountPurpose,
        createdAt: newUser.createdAt
      }
    })
  } catch (err) {
    console.error('Registration error:', err)
    return res.status(500).json({
      error: 'ServerError',
      message: 'Failed to complete registration.'
    })
  }
}

router.post('/register', registerLimiter, handleRegister)
router.post('/signup', registerLimiter, handleRegister)

/**
 * POST /api/auth/guest
 */
router.post('/guest', guestLimiter, (req, res) => {
  try {
    const user = db.createGuestUser()
    const token = generateToken({ id: user.id, email: user.email, name: user.name })
    setSessionCookie(res, token)

    return res.status(201).json({
      success: true,
      message: 'Guest session created.',
      token,
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        accountPurpose: user.accountPurpose,
        createdAt: user.createdAt
      }
    })
  } catch (err) {
    console.error('Guest session error:', err)
    return res.status(500).json({
      error: 'ServerError',
      message: 'Failed to start a guest session.'
    })
  }
})

/**
 * POST /api/auth/google
 * Body: { credential } — Google Identity Services ID token
 */
router.post('/google', async (req, res) => {
  try {
    const { credential } = req.body || {}
    if (!credential) {
      return res.status(400).json({
        error: 'ValidationError',
        message: 'A Google credential is required.'
      })
    }

    const claims = await verifyGoogleIdToken(String(credential))
    const user = db.findOrCreateGoogleUser({
      googleSub: claims.sub,
      email: claims.email,
      name: claims.name
    })

    const token = generateToken({ id: user.id, email: user.email, name: user.name })
    setSessionCookie(res, token)

    return res.json({
      success: true,
      message: 'Signed in with Google.',
      token,
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        accountPurpose: user.accountPurpose,
        createdAt: user.createdAt
      }
    })
  } catch (err) {
    console.error('Google sign-in error:', err.message)
    return res.status(401).json({
      error: 'InvalidGoogleCredential',
      message: err.message || 'Google sign-in could not be completed.'
    })
  }
})

/**
 * POST /api/auth/login
 * Body: { email, password }
 */
router.post('/login', loginLimiter, async (req, res) => {
  try {
    const { email, password } = req.body || {}

    if (!email || !password) {
      return res.status(400).json({
        error: 'ValidationError',
        message: 'Both email and password are required.'
      })
    }

    const user = db.findUserByEmail(email)
    if (!user?.passwordHash) {
      return res.status(401).json({
        error: 'InvalidCredentials',
        message: 'Invalid email or password.'
      })
    }

    const isMatch = await comparePassword(password, user.passwordHash)
    if (!isMatch) {
      return res.status(401).json({
        error: 'InvalidCredentials',
        message: 'Invalid email or password.'
      })
    }

    const token = generateToken({
      id: user.id,
      email: user.email,
      name: user.name
    })
    setSessionCookie(res, token)

    return res.json({
      success: true,
      message: 'Login successful.',
      token,
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        accountPurpose: user.accountPurpose,
        createdAt: user.createdAt
      }
    })
  } catch (err) {
    console.error('Login error:', err)
    return res.status(500).json({
      error: 'ServerError',
      message: 'Failed to process login.'
    })
  }
})

/**
 * GET /api/auth/me
 * Header: Authorization: Bearer <token>
 */
router.get('/me', (req, res, next) => {
  requireAuth(req, res, (err) => {
    if (err) return next(err)
    if (!req.user) return res.status(401).json({ error: 'Not signed in' })
    try {
      const user = db.findUserById(req.user.id)
      if (!user) {
        return res.status(404).json({ error: 'NotFound', message: 'User no longer exists.' })
      }
      return res.json({ success: true, user: { id: user.id, email: user.email, name: user.name, accountPurpose: user.accountPurpose, createdAt: user.createdAt } })
    } catch (err) {
      console.error('Auth /me error:', err)
      return res.status(500).json({ error: 'Could not load your account' })
    }
  })
})

/**
 * POST /api/auth/logout
 */
router.post('/logout', (req, res) => {
  clearSessionCookie(res)
  return res.json({
    success: true,
    message: 'Logged out successfully.'
  })
})

/**
 * GET /api/auth/google/start
 */
router.get('/google/start', (req, res) => {
  try {
    const { clientId } = getGoogleOAuthConfig()
    const state = randomBytes(32).toString('hex')

    let returnOrigin = frontendUrl()
    if (req.query.origin) {
      returnOrigin = String(req.query.origin).replace(/\/$/, '')
    } else if (req.headers.referer) {
      try {
        returnOrigin = new URL(req.headers.referer).origin
      } catch {}
    }

    pendingGoogleLogins.set(state, {
      expiresAt: Date.now() + 10 * 60 * 1000,
      returnOrigin,
    })

    // Clean expired states
    for (const [key, value] of pendingGoogleLogins) {
      if (value.expiresAt <= Date.now()) pendingGoogleLogins.delete(key)
    }

    return res.redirect(buildGoogleAuthorizationUrl({
      clientId,
      redirectUri: googleSignInRedirect(),
      scope: 'openid email profile',
      state,
      prompt: 'select_account',
    }))
  } catch (err) {
    console.error('Google sign-in could not start:', err.message)
    return res.redirect(`${frontendUrl()}/?auth=error`)
  }
})

/**
 * GET /api/auth/google/callback
 */
router.get('/google/callback', async (req, res) => {
  const state = String(req.query.state || '')
  const pending = pendingGoogleLogins.get(state)
  pendingGoogleLogins.delete(state)

  const targetFrontend = pending?.returnOrigin || frontendUrl()

  if (!pending || pending.expiresAt <= Date.now() || req.query.error || !req.query.code) {
    return res.redirect(`${targetFrontend}/?auth=error`)
  }

  try {
    const tokens = await exchangeGoogleCode({
      code: String(req.query.code),
      redirectUri: googleSignInRedirect(),
    })
    const claims = await verifyGoogleIdToken(tokens.id_token)
    const user = db.findOrCreateGoogleUser({
      googleSub: claims.sub,
      email: claims.email,
      name: claims.name,
    })
    const token = generateToken({ id: user.id, email: user.email, name: user.name })
    setSessionCookie(res, token)
    return res.redirect(`${targetFrontend}/?auth=success`)
  } catch (err) {
    console.error('Google sign-in callback failed:', err.message)
    return res.redirect(`${targetFrontend}/?auth=error`)
  }
})

export default router
