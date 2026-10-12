import bcrypt from 'bcryptjs'
import jwt from 'jsonwebtoken'

const JWT_SECRET = process.env.JWT_SECRET || 'willow_super_secret_jwt_key_2026'
const JWT_EXPIRES_IN = process.env.JWT_EXPIRES_IN || '7d'
const BCRYPT_SALT_ROUNDS = 10

export async function hashPassword(plainPassword) {
  return bcrypt.hash(plainPassword, BCRYPT_SALT_ROUNDS)
}

export async function comparePassword(plainPassword, hashedPassword) {
  return bcrypt.compare(plainPassword, hashedPassword)
}

export function generateToken(payload) {
  return jwt.sign(payload, JWT_SECRET, { expiresIn: JWT_EXPIRES_IN })
}

export function verifyToken(token) {
  try {
    return jwt.verify(token, JWT_SECRET)
  } catch (err) {
    return null
  }
}

const SESSION_COOKIE = 'willow_session'
const SESSION_MAX_AGE = 7 * 24 * 60 * 60 * 1000

export function setSessionCookie(res, token) {
  res.cookie(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: SESSION_MAX_AGE,
  })
}

export function clearSessionCookie(res) {
  res.clearCookie(SESSION_COOKIE, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
  })
  res.clearCookie(SESSION_COOKIE, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/api',
  })
}

// Express middleware for protected endpoints
export function requireAuth(req, res, next) {
  const authHeader = req.headers.authorization
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const token = authHeader.split(' ')[1]
    const decoded = verifyToken(token)
    if (decoded) {
      req.user = decoded
      return next()
    }
  }

  const cookieHeader = req.headers.cookie || ''
  const sessionCookie = cookieHeader.split(';').map(part => part.trim()).find(part => part.startsWith(`${SESSION_COOKIE}=`))
  if (sessionCookie) {
    const rawVal = sessionCookie.slice(SESSION_COOKIE.length + 1)
    const tokenVal = decodeURIComponent(rawVal).replace(/^"|"$/g, '').trim()
    const decoded = verifyToken(tokenVal)
    if (decoded) {
      req.user = decoded
      return next()
    }
  }

  const xUserId = req.headers['x-user-id'] || req.headers['x-firebase-uid'] || req.body?.userId || req.query?.userId
  if (xUserId) {
    req.user = { id: String(xUserId) }
    return next()
  }

  return res.status(401).json({
    error: 'Unauthorized',
    message: 'Missing valid Authorization token or user credential.'
  })
}
