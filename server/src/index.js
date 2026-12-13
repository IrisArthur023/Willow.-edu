import 'dotenv/config'
import express from 'express'
import cors from 'cors'
import helmet from 'helmet'
import authRoutes from './routes/authRoutes.js'
import studyRoutes from './routes/studyRoutes.js'
import telegramRoutes from './routes/telegramRoutes.js'
import notionRoutes from './routes/notionRoutes.js'
import { getGoogleOAuthConfig } from './googleOAuth.js'
import { assertJwtSecret } from './auth.js'
import { assertCalendarTokenEncryptionKey, migrateCalendarTokensAtRest, migrateGoogleTasksTokensAtRest, migrateNotionTokensAtRest } from './db.js'

const app = express()
const PORT = process.env.PORT || 5000

// Configured allowed origins
const allowedOrigins = new Set([
  'http://localhost:5173',
  'http://localhost:5174',
  'http://127.0.0.1:5173',
  'http://127.0.0.1:5174',
])
if (process.env.FRONTEND_URL) {
  allowedOrigins.add(process.env.FRONTEND_URL.trim().replace(/\/$/, ''))
}

// Middleware
app.use(helmet())
app.use(cors({
  origin: (origin, callback) => {
    if (!origin) return callback(null, true)
    const normalized = origin.trim().replace(/\/$/, '')
    if (allowedOrigins.has(normalized) || /^https?:\/\/(localhost|127\.0\.0\.1):\d+$/.test(normalized)) {
      return callback(null, true)
    }
    return callback(new Error(`CORS blocked for origin: ${origin}`))
  },
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'X-Install-Id', 'Idempotency-Key']
}))
app.use(express.json())

// Health check endpoint
app.get('/api/health', (req, res) => {
  let googleOAuthReady = false
  try {
    const config = getGoogleOAuthConfig()
    googleOAuthReady = Boolean(config.clientId && config.clientSecret)
  } catch {}

  res.json({
    status: 'ok',
    service: 'willow-backend',
    googleOAuthReady,
    timestamp: new Date().toISOString()
  })
})

// Authentication and study routes
app.use('/api/auth', authRoutes)
app.use('/api/study', studyRoutes)
app.use('/api/telegram', telegramRoutes)
app.use('/api/notion', notionRoutes)

// 404 handler
app.use((req, res) => {
  res.status(404).json({
    error: 'NotFound',
    message: `Cannot ${req.method} ${req.originalUrl}`
  })
})

// Global error handler
app.use((err, req, res, next) => {
  console.error('Unhandled server error:', err)
  res.status(500).json({
    error: 'InternalServerError',
    message: err.message || 'Something went wrong.'
  })
})

// Require valid Google OAuth configuration in environment variables
assertJwtSecret()
assertCalendarTokenEncryptionKey()
migrateCalendarTokensAtRest()
migrateGoogleTasksTokensAtRest()
migrateNotionTokensAtRest()
getGoogleOAuthConfig()

app.listen(PORT, () => {
  console.log(`🚀 Willow Auth Backend running at http://localhost:${PORT}`)
  console.log(`📡 Health check: http://localhost:${PORT}/api/health`)
  console.log(`🔐 Auth API:     http://localhost:${PORT}/api/auth`)
  console.log(`📝 Notion API:   http://localhost:${PORT}/api/notion`)
})

export default app
