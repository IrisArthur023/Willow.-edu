import { Router } from 'express'
import { randomBytes } from 'node:crypto'
import { db } from '../db.js'
import { requireAuth } from '../auth.js'
import { assertNotionEncryptionKey, notion, toBlocks } from '../notion.js'
import {
  getGoogleOAuthConfig,
  exchangeGoogleCode,
  buildGoogleAuthorizationUrl
} from '../googleOAuth.js'

const router = Router()
const pendingCalendarAuth = new Map()
const pendingGoogleTasksAuth = new Map()
const GOOGLE_TASKS_SCOPE = 'https://www.googleapis.com/auth/tasks.readonly'
const EVENT_TYPES = new Set(['class', 'assignment', 'exam', 'study_session', 'lab', 'club', 'personal', 'break'])
const TASK_STATUSES = new Set(['not_started', 'in_progress', 'done'])
const TASK_PRIORITIES = new Set(['low', 'medium', 'high'])

function validDate(value) {
  return typeof value === 'string' && value.length <= 100 && Number.isFinite(Date.parse(value))
}

function validateEvent(data, existing = {}) {
  const event = { ...existing, ...data }
  if (typeof event.title !== 'string' || !event.title.trim() || event.title.trim().length > 180) return 'A title of 1 to 180 characters is required.'
  if (!EVENT_TYPES.has(event.type || 'class')) return 'Choose a supported event type.'
  if (!validDate(event.start) || !validDate(event.end) || Date.parse(event.end) <= Date.parse(event.start)) return 'A valid start and end time are required; the end must be later than the start.'
  if (event.recurrenceRule != null && (typeof event.recurrenceRule !== 'string' || event.recurrenceRule.length > 500)) return 'The recurrence rule is too long.'
  return null
}

function validateTask(data, existing = {}) {
  const task = { ...existing, ...data }
  if (typeof task.title !== 'string' || !task.title.trim() || task.title.trim().length > 180) return 'A title of 1 to 180 characters is required.'
  if (task.dueAt != null && !validDate(task.dueAt)) return 'The due date must be a valid date.'
  if (task.effortEstimate != null && (!Number.isFinite(Number(task.effortEstimate)) || Number(task.effortEstimate) < 0 || Number(task.effortEstimate) > 10000)) return 'Effort estimate must be between 0 and 10000 minutes.'
  if (!TASK_PRIORITIES.has(task.priority || 'medium')) return 'Choose low, medium, or high priority.'
  if (!TASK_STATUSES.has(task.status || 'not_started')) return 'Choose not_started, in_progress, or done status.'
  if (task.subtasks != null && (!Array.isArray(task.subtasks) || task.subtasks.length > 30 || task.subtasks.some(item => typeof item !== 'string' || item.length > 180))) return 'Subtasks must be up to 30 short text items.'
  return null
}

function calendarReturnUrl(status, origin, returnPath = '/onboarding', reason = '') {
  const base = (origin || process.env.FRONTEND_URL || 'http://localhost:5174').trim().replace(/^["']|["']$/g, '').replace(/\/$/, '')
  const safePath = returnPath && returnPath.startsWith('/') ? returnPath : `/${returnPath || 'onboarding'}`
  const url = new URL(safePath, base)
  url.searchParams.set('calendar', status)
  if (reason) url.searchParams.set('calendarError', reason)
  return url.toString()
}

function googleTasksReturnUrl(status, origin, returnPath = '/', reason = '') {
  const base = (origin || process.env.FRONTEND_URL || 'http://localhost:5174').trim().replace(/^["']|["']$/g, '').replace(/\/$/, '')
  const safePath = returnPath && returnPath.startsWith('/') ? returnPath : '/'
  const url = new URL(safePath, base)
  url.searchParams.set('googleTasks', status)
  if (reason) url.searchParams.set('googleTasksError', reason)
  return url.toString()
}

// All study plan, time, and money routes require authentication
router.use((req, res, next) => {
  if (req.method === 'GET' && (req.path === '/calendar/callback' || req.path === '/calendar/callback/' || req.path === '/integrations/google/callback' || req.path === '/integrations/google/callback/')) return next()
  return requireAuth(req, res, next)
})

// ── 1. ONBOARDING & STUDY PLAN ──
// Student-owned calendar events and assignments
router.get('/events', (req, res) => {
  try {
    return res.json({ success: true, events: db.listCalendarEvents(req.user.id) })
  } catch (err) {
    return res.status(500).json({ error: 'ServerError', message: err.message })
  }
})

router.post('/events', (req, res) => {
  const data = req.body || {}
  const validationError = validateEvent(data)
  if (validationError) return res.status(400).json({ error: 'ValidationError', message: validationError })
  try {
    return res.status(201).json({ success: true, event: db.createCalendarEvent(req.user.id, data) })
  } catch (err) {
    return res.status(500).json({ error: 'ServerError', message: err.message })
  }
})

router.patch('/events/:id', (req, res) => {
  try {
    const current = db.getCalendarEvent(req.user.id, req.params.id)
    if (!current) return res.status(404).json({ error: 'NotFound', message: 'Calendar event not found.' })
    const data = req.body || {}
    const validationError = validateEvent(data, current)
    if (validationError) return res.status(400).json({ error: 'ValidationError', message: validationError })
    const event = db.updateCalendarEvent(req.user.id, req.params.id, data)
    return res.json({ success: true, event })
  } catch (err) {
    return res.status(500).json({ error: 'ServerError', message: err.message })
  }
})

router.delete('/events/:id', (req, res) => {
  try {
    if (!db.deleteCalendarEvent(req.user.id, req.params.id)) return res.status(404).json({ error: 'NotFound', message: 'Calendar event not found.' })
    return res.json({ success: true })
  } catch (err) {
    return res.status(500).json({ error: 'ServerError', message: err.message })
  }
})

router.get('/tasks', (req, res) => {
  try {
    return res.json({ success: true, tasks: db.listTasks(req.user.id) })
  } catch (err) {
    return res.status(500).json({ error: 'ServerError', message: err.message })
  }
})

router.post('/tasks', (req, res) => {
  const data = req.body || {}
  const validationError = validateTask(data)
  if (validationError) return res.status(400).json({ error: 'ValidationError', message: validationError })
  if (data.eventId && !db.getCalendarEvent(req.user.id, data.eventId)) return res.status(400).json({ error: 'ValidationError', message: 'Linked calendar event was not found.' })
  try {
    return res.status(201).json({ success: true, task: db.createTask(req.user.id, data) })
  } catch (err) {
    return res.status(500).json({ error: 'ServerError', message: err.message })
  }
})

router.patch('/tasks/:id', (req, res) => {
  try {
    const current = db.getTask(req.user.id, req.params.id)
    if (!current) return res.status(404).json({ error: 'NotFound', message: 'Task not found.' })
    const data = req.body || {}
    const validationError = validateTask(data, current)
    if (validationError) return res.status(400).json({ error: 'ValidationError', message: validationError })
    const eventId = data.eventId === undefined ? current.eventId : data.eventId
    if (eventId && !db.getCalendarEvent(req.user.id, eventId)) return res.status(400).json({ error: 'ValidationError', message: 'Linked calendar event was not found.' })
    const task = db.updateTask(req.user.id, req.params.id, data)
    return res.json({ success: true, task })
  } catch (err) {
    return res.status(500).json({ error: 'ServerError', message: err.message })
  }
})

router.delete('/tasks/:id', (req, res) => {
  try {
    if (!db.deleteTask(req.user.id, req.params.id)) return res.status(404).json({ error: 'NotFound', message: 'Task not found.' })
    return res.json({ success: true })
  } catch (err) {
    return res.status(500).json({ error: 'ServerError', message: err.message })
  }
})

router.get('/plan', (req, res) => {
  try {
    const plan = db.getStudyPlan(req.user.id)
    return res.json({ success: true, plan })
  } catch (err) {
    return res.status(500).json({ error: 'ServerError', message: err.message })
  }
})

router.post('/plan', (req, res) => {
  try {
    const plan = db.saveStudyPlan(req.user.id, req.body || {})
    return res.json({ success: true, plan })
  } catch (err) {
    return res.status(500).json({ error: 'ServerError', message: err.message })
  }
})

// ── BUDGET ──
router.get('/budget', (req, res) => {
  try {
    const budget = db.getBudget(req.user.id)
    return res.json({ success: true, budget })
  } catch (err) {
    return res.status(500).json({ error: 'ServerError', message: err.message })
  }
})

router.post('/budget', (req, res) => {
  try {
    const budget = db.saveBudget(req.user.id, req.body || {})
    return res.json({ success: true, budget })
  } catch (err) {
    return res.status(500).json({ error: 'ServerError', message: err.message })
  }
})

// ── 3. TIME TRACKING (study_sessions) ──
router.get('/sessions', (req, res) => {
  try {
    const sessions = db.getStudySessions(req.user.id)
    return res.json({ success: true, sessions })
  } catch (err) {
    return res.status(500).json({ error: 'ServerError', message: err.message })
  }
})

router.post('/sessions', (req, res) => {
  try {
    const { startedAt, minutes, subject, source } = req.body || {}
    if (!minutes) {
      return res.status(400).json({ error: 'ValidationError', message: 'Minutes are required.' })
    }
    const session = db.addStudySession(req.user.id, { startedAt, minutes, subject, source })
    return res.status(201).json({ success: true, session })
  } catch (err) {
    return res.status(500).json({ error: 'ServerError', message: err.message })
  }
})

router.delete('/sessions/:id', (req, res) => {
  try {
    db.deleteStudySession(req.user.id, req.params.id)
    return res.json({ success: true, message: 'Session deleted.' })
  } catch (err) {
    return res.status(500).json({ error: 'ServerError', message: err.message })
  }
})

// ── 4. MONEY TRACKING (expenses) ──
router.get('/expenses', (req, res) => {
  try {
    const expenses = db.getExpenses(req.user.id)
    return res.json({ success: true, expenses })
  } catch (err) {
    return res.status(500).json({ error: 'ServerError', message: err.message })
  }
})

router.post('/expenses', (req, res) => {
  try {
    const { amountMinor, currency, category, spentOn, note } = req.body || {}
    if (amountMinor === undefined || amountMinor === null) {
      return res.status(400).json({ error: 'ValidationError', message: 'Amount in minor currency units is required.' })
    }
    const expense = db.addExpense(req.user.id, { amountMinor, currency, category, spentOn, note })
    return res.status(201).json({ success: true, expense })
  } catch (err) {
    return res.status(500).json({ error: 'ServerError', message: err.message })
  }
})

router.delete('/expenses/:id', (req, res) => {
  try {
    db.deleteExpense(req.user.id, req.params.id)
    return res.json({ success: true, message: 'Expense deleted.' })
  } catch (err) {
    return res.status(500).json({ error: 'ServerError', message: err.message })
  }
})

// ── 5. WEEKLY SUMMARY (/today/week) ──
router.get('/summary/week', (req, res) => {
  try {
    const userId = req.user.id
    const plan = db.getStudyPlan(userId) || {}
    const budget = db.getBudget(userId) || { monthlyAmountMinor: 0, currency: 'USD' }
    const sessions = db.getStudySessions(userId)
    const expenses = db.getExpenses(userId)

    // Summaries and charts share a Monday-to-Sunday calendar week.
    const now = new Date()
    const todayUtc = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()))
    const weekStart = new Date(todayUtc)
    weekStart.setUTCDate(todayUtc.getUTCDate() - ((todayUtc.getUTCDay() + 6) % 7))
    const weekEnd = new Date(weekStart)
    weekEnd.setUTCDate(weekStart.getUTCDate() + 7)
    const weekSessions = sessions.filter(s => {
      const startedAt = new Date(s.startedAt)
      return startedAt >= weekStart && startedAt < weekEnd
    })
    const hoursByDate = new Map()
    for (const session of weekSessions) {
      const date = new Date(session.startedAt).toISOString().slice(0, 10)
      hoursByDate.set(date, (hoursByDate.get(date) || 0) + (Number(session.minutes) || 0) / 60)
    }
    const dailyHours = Array.from({ length: 7 }, (_, index) => {
      const date = new Date(weekStart)
      date.setUTCDate(weekStart.getUTCDate() + index)
      const key = date.toISOString().slice(0, 10)
      return { date: key, hours: Number((hoursByDate.get(key) || 0).toFixed(2)) }
    })
    const totalMinutes = weekSessions.reduce((acc, s) => acc + (s.minutes || 0), 0)
    const studiedHours = Number((totalMinutes / 60).toFixed(1))

    // Planned hours from plan (default 10h if not set)
    const plannedHours = Number(plan.availability?.weeklyHoursGoal || plan.weeklyHoursGoal || 10)

    // Current month spend
    const currentMonth = now.toISOString().slice(0, 7) // 'YYYY-MM'
    const monthExpenses = expenses.filter(e => (e.spentOn || '').startsWith(currentMonth))
    const totalSpentMinor = monthExpenses.reduce((acc, e) => acc + (e.amountMinor || 0), 0)
    const monthlyBudgetMinor = budget.monthlyAmountMinor || 0
    const currency = budget.currency || 'USD'
    const daysInMonth = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 0)).getUTCDate()
    const spendByDate = new Map()
    for (const expense of monthExpenses) {
      const date = expense.spentOn
      spendByDate.set(date, (spendByDate.get(date) || 0) + (Number(expense.amountMinor) || 0))
    }
    const dailySpendMinor = Array.from({ length: daysInMonth }, (_, index) => {
      const date = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), index + 1)).toISOString().slice(0, 10)
      return { date, minor: spendByDate.get(date) || 0 }
    })

    // Cost per study hour (calculated for this month or past 30 days)
    const monthSessions = sessions.filter(s => (s.startedAt || '').startsWith(currentMonth))
    const monthMinutes = monthSessions.reduce((acc, s) => acc + (s.minutes || 0), 0)
    const monthHours = monthMinutes / 60
    const costPerHourMinor = monthHours > 0 ? Math.round(totalSpentMinor / monthHours) : 0

    // Calm message when spending passes 80%
    const spendPct = monthlyBudgetMinor > 0 ? Math.round((totalSpentMinor / monthlyBudgetMinor) * 100) : 0
    let budgetNotice = null
    if (monthlyBudgetMinor > 0 && spendPct >= 80) {
      const budgetMajor = (monthlyBudgetMinor / 100).toFixed(2)
      const spentMajor = (totalSpentMinor / 100).toFixed(2)
      if (spendPct >= 100) {
        budgetNotice = `You've reached your ${currency} ${budgetMajor} monthly study budget. Take a gentle breath—we can adjust and prioritize remaining study resources whenever you are ready.`
      } else {
        budgetNotice = `You've utilized ${spendPct}% of your ${currency} ${budgetMajor} monthly study allowance (${currency} ${spentMajor} spent). Willow will keep tracking quietly with you.`
      }
    }

    return res.json({
      success: true,
      summary: {
        plannedHours,
        studiedHours,
        dailyHours,
        dailySpendMinor,
        progressPercent: Math.min(100, plannedHours > 0 ? Math.round((studiedHours / plannedHours) * 100) : 0),
        monthlyBudgetMinor,
        totalSpentMinor,
        spendPercent: spendPct,
        currency,
        costPerHourMinor,
        budgetNotice,
        recentSessionsCount: weekSessions.length,
        recentExpensesCount: monthExpenses.length
      }
    })
  } catch (err) {
    return res.status(500).json({ error: 'ServerError', message: err.message })
  }
})

// ── 2. GOOGLE CALENDAR (calendar.events.readonly) ──
router.get('/calendar', (req, res) => {
  try {
    const conn = db.getCalendarConnection(req.user.id)
    return res.json({ success: true, calendar: conn })
  } catch (err) {
    return res.status(500).json({ error: 'ServerError', message: err.message })
  }
})

router.post('/calendar/connect', (req, res) => {
  try {
    const { clientId, redirectUri } = getGoogleOAuthConfig()
    const state = randomBytes(32).toString('hex')

    let returnOrigin = (process.env.FRONTEND_URL || 'http://localhost:5174').trim().replace(/^["']|["']$/g, '').replace(/\/$/, '')
    let returnPath = '/onboarding'
    if (req.headers.referer) {
      try {
        const refUrl = new URL(req.headers.referer)
        returnOrigin = refUrl.origin
        returnPath = refUrl.pathname || '/onboarding'
      } catch {}
    }
    if (req.query.returnTo || req.body?.returnTo) {
      returnPath = String(req.query.returnTo || req.body?.returnTo)
    }

    pendingCalendarAuth.set(state, {
      userId: req.user.id,
      returnOrigin,
      returnPath,
      expiresAt: Date.now() + 10 * 60 * 1000,
    })
    for (const [key, value] of pendingCalendarAuth) {
      if (value.expiresAt <= Date.now()) pendingCalendarAuth.delete(key)
    }

    const authorizationUrl = buildGoogleAuthorizationUrl({
      clientId,
      redirectUri,
      scope: 'openid email profile https://www.googleapis.com/auth/calendar.events.readonly',
      state,
      prompt: 'consent',
    })

    return res.json({ success: true, authorizationUrl })
  } catch (err) {
    return res.status(503).json({ error: 'GoogleOAuthUnavailable', message: err.message })
  }
})

router.get('/calendar/callback', async (req, res) => {
  const state = String(req.query.state || '')
  const pending = pendingCalendarAuth.get(state)
  pendingCalendarAuth.delete(state)

  if (!pending || pending.expiresAt <= Date.now() || req.query.error || !req.query.code) {
    const reason = req.query.error === 'access_denied'
      ? 'access_denied'
      : req.query.error
        ? 'google_authorization_failed'
        : !req.query.code
          ? 'authorization_code_missing'
          : 'state_expired'
    return res.redirect(calendarReturnUrl('error', pending?.returnOrigin, pending?.returnPath, reason))
  }

  try {
    const { redirectUri } = getGoogleOAuthConfig()
    const tokens = await exchangeGoogleCode({
      code: String(req.query.code || ''),
      redirectUri,
    })

    db.saveCalendarConnection(pending.userId, {
      accessToken: tokens.access_token,
      refreshToken: tokens.refresh_token,
      expiry: Date.now() + (Number(tokens.expires_in) || 3600) * 1000,
    })
    return res.redirect(calendarReturnUrl('connected', pending.returnOrigin, pending.returnPath))
  } catch (err) {
    console.error('Google Calendar OAuth callback failed:', err.message)
    return res.redirect(calendarReturnUrl('error', pending?.returnOrigin, pending?.returnPath, 'token_exchange_failed'))
  }
})

router.post('/calendar/disconnect', (req, res) => {
  try {
    db.disconnectCalendar(req.user.id)
    return res.json({ success: true, calendar: { connected: false }, message: 'Tokens securely deleted.' })
  } catch (err) {
    return res.status(500).json({ error: 'ServerError', message: err.message })
  }
})

router.post('/calendar/sync', async (req, res) => {
  try {
    const conn = db.getCalendarConnection(req.user.id)
    if (!conn.connected) {
      return res.json({ success: false, message: 'Google Calendar is not connected.', events: db.listCalendarEvents(req.user.id) })
    }
    const token = await db.getValidCalendarAccessToken(req.user.id)
    if (!token) {
      return res.json({ success: false, message: 'Could not obtain valid Google access token.', events: db.listCalendarEvents(req.user.id) })
    }

    const now = new Date()
    const oneMonthAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000).toISOString()
    const threeMonthsAhead = new Date(now.getTime() + 90 * 24 * 60 * 60 * 1000).toISOString()

    const gUrl = `https://www.googleapis.com/calendar/v3/calendars/primary/events?timeMin=${encodeURIComponent(oneMonthAgo)}&timeMax=${encodeURIComponent(threeMonthsAhead)}&singleEvents=true&orderBy=startTime&maxResults=100`
    const gRes = await fetch(gUrl, {
      headers: { Authorization: `Bearer ${token}` }
    })

    if (!gRes.ok) {
      const gError = await gRes.json().catch(() => ({}))
      const providerMessage = gError.error?.message || gError.error_description
      const message = gRes.status === 401 || gRes.status === 403
        ? 'Google rejected Calendar access. Reconnect your Google Calendar and try again.'
        : providerMessage || `Google Calendar request failed with status ${gRes.status}.`
      return res.status(502).json({
        error: 'GoogleCalendarApiError',
        message,
        providerStatus: gRes.status,
        events: db.listCalendarEvents(req.user.id),
      })
    }

    const gData = await gRes.json()
    const items = gData.items || []
    const existingEvents = db.listCalendarEvents(req.user.id)

    for (const item of items) {
      const gId = `gcal_${item.id}`
      const alreadyExists = existingEvents.some(e => e.id === gId || e.googleEventId === item.id)
      if (!alreadyExists && item.summary) {
        const start = item.start?.dateTime || (item.start?.date ? `${item.start.date}T09:00:00.000Z` : null)
        const end = item.end?.dateTime || (item.end?.date ? `${item.end.date}T10:00:00.000Z` : null)
        if (start && end) {
          db.createCalendarEvent(req.user.id, {
            id: gId,
            title: item.summary,
            description: item.description || '',
            type: 'class',
            start,
            end,
            source: 'google_calendar',
            googleEventId: item.id,
          })
        }
      }
    }

    return res.json({
      success: true,
      events: db.listCalendarEvents(req.user.id),
      message: 'Calendar synchronized successfully.'
    })
  } catch (err) {
    return res.status(500).json({ error: 'ServerError', message: err.message, events: db.listCalendarEvents(req.user.id) })
  }
})

// ── GOOGLE TASKS INTEGRATION (tasks.readonly, read-only sync) ──
// Refresh-token exchange happens server-side only; GOOGLE_CLIENT_SECRET never leaves the server.
router.get('/integrations/google/access-token', async (req, res) => {
  try {
    const conn = db.getGoogleTasksConnection(req.user.id)
    if (!conn.connected) {
      return res.status(404).json({
        error: 'GoogleTasksNotConnected',
        code: 'GOOGLE_TASKS_NOT_CONNECTED',
        message: 'Google Tasks is not connected. Connect it first to load your Google tasks.',
      })
    }
    const accessToken = await db.getValidGoogleTasksAccessToken(req.user.id)
    if (!accessToken) {
      return res.status(401).json({
        error: 'GoogleTasksReauthRequired',
        code: 'GOOGLE_TASKS_REAUTH_REQUIRED',
        message: 'Google Tasks authorization expired. Please reconnect Google Tasks.',
      })
    }
    const refreshed = db.getGoogleTasksConnection(req.user.id)
    return res.json({
      success: true,
      accessToken,
      expiresAt: refreshed.expiresAt || new Date(Date.now() + 3600 * 1000).toISOString(),
    })
  } catch (err) {
    if (err.code === 'GOOGLE_TASKS_REAUTH_REQUIRED') {
      return res.status(401).json({ error: 'GoogleTasksReauthRequired', code: err.code, message: err.message })
    }
    return res.status(500).json({ error: 'ServerError', message: err.message })
  }
})

router.post('/integrations/google/connect', (req, res) => {
  try {
    const { clientId, tasksRedirectUri } = getGoogleOAuthConfig()
    const state = randomBytes(32).toString('hex')

    let returnOrigin = (process.env.FRONTEND_URL || 'http://localhost:5174').trim().replace(/^["']|["']$/g, '').replace(/\/$/, '')
    let returnPath = '/'
    if (req.headers.referer) {
      try {
        const refUrl = new URL(req.headers.referer)
        returnOrigin = refUrl.origin
        returnPath = refUrl.pathname || '/'
      } catch {}
    }
    if (req.query.returnTo || req.body?.returnTo) {
      returnPath = String(req.query.returnTo || req.body?.returnTo)
    }

    pendingGoogleTasksAuth.set(state, {
      userId: req.user.id,
      returnOrigin,
      returnPath,
      expiresAt: Date.now() + 10 * 60 * 1000,
    })
    for (const [key, value] of pendingGoogleTasksAuth) {
      if (value.expiresAt <= Date.now()) pendingGoogleTasksAuth.delete(key)
    }

    const authorizationUrl = buildGoogleAuthorizationUrl({
      clientId,
      redirectUri: tasksRedirectUri,
      scope: GOOGLE_TASKS_SCOPE,
      state,
      prompt: 'consent',
    })

    return res.json({ success: true, authorizationUrl })
  } catch (err) {
    return res.status(503).json({ error: 'GoogleOAuthUnavailable', message: err.message })
  }
})

router.get('/integrations/google/callback', async (req, res) => {
  const state = String(req.query.state || '')
  const pending = pendingGoogleTasksAuth.get(state)
  pendingGoogleTasksAuth.delete(state)

  if (!pending || pending.expiresAt <= Date.now() || req.query.error || !req.query.code) {
    const reason = req.query.error === 'access_denied'
      ? 'access_denied'
      : req.query.error
        ? 'google_authorization_failed'
        : !req.query.code
          ? 'authorization_code_missing'
          : 'state_expired'
    return res.redirect(googleTasksReturnUrl('error', pending?.returnOrigin, pending?.returnPath, reason))
  }

  try {
    const { tasksRedirectUri } = getGoogleOAuthConfig()
    const tokens = await exchangeGoogleCode({
      code: String(req.query.code || ''),
      redirectUri: tasksRedirectUri,
    })

    db.saveGoogleTasksConnection(pending.userId, {
      accessToken: tokens.access_token,
      refreshToken: tokens.refresh_token,
      expiry: Date.now() + (Number(tokens.expires_in) || 3600) * 1000,
    })
    return res.redirect(googleTasksReturnUrl('connected', pending.returnOrigin, pending.returnPath))
  } catch (err) {
    console.error('Google Tasks OAuth callback failed:', err.message)
    return res.redirect(googleTasksReturnUrl('error', pending?.returnOrigin, pending?.returnPath, 'token_exchange_failed'))
  }
})

router.post('/integrations/google/disconnect', (req, res) => {
  try {
    db.disconnectGoogleTasks(req.user.id)
    return res.json({ success: true, ...db.getGoogleTasksConnection(req.user.id), message: 'Google Tasks tokens securely deleted.' })
  } catch (err) {
    return res.status(500).json({ error: 'ServerError', message: err.message })
  }
})

// ── NOTES ──
router.get('/notes', (req, res) => {
  return res.json({ success: true, notes: db.listNotes(req.user.id) })
})

router.post('/notes', (req, res) => {
  const note = db.createNote(req.user.id, req.body || {})
  return res.status(201).json({ success: true, note })
})

router.patch('/notes/:id', (req, res) => {
  const note = db.updateNote(req.user.id, req.params.id, req.body || {})
  if (!note) return res.status(404).json({ error: 'NotFound', message: 'Note not found.' })
  return res.json({ success: true, note })
})

router.delete('/notes/:id', (req, res) => {
  const deleted = db.deleteNote(req.user.id, req.params.id)
  if (!deleted) return res.status(404).json({ error: 'NotFound', message: 'Note not found.' })
  return res.json({ success: true })
})

// ── NOTION DATABASE INTEGRATION (per-user internal integration token) ──
router.post('/integrations/notion', async (req, res) => {
  const apiKey = typeof req.body?.apiKey === 'string' ? req.body.apiKey.trim() : ''
  const rawDatabaseId = typeof req.body?.databaseId === 'string' ? req.body.databaseId.trim() : ''
  const databaseId = rawDatabaseId.replace(/-/g, '')
  if (!/^\S{20,200}$/.test(apiKey) || !/^(secret_|ntn_)/.test(apiKey)) {
    return res.status(400).json({ error: 'ValidationError', message: 'Enter a valid Notion integration key beginning with secret_ or ntn_.' })
  }
  if (!/^[\da-f]{32}$/i.test(databaseId)) {
    return res.status(400).json({ error: 'ValidationError', message: 'Enter a valid 32-character Notion database ID.' })
  }

  try {
    assertNotionEncryptionKey()
  } catch {
    return res.status(500).json({ error: 'NotionConfigurationError', message: 'Notion key encryption is not configured on this server.' })
  }

  try {
    const [self, database] = await Promise.all([
      notion(apiKey, '/users/me'),
      notion(apiKey, `/databases/${encodeURIComponent(databaseId)}`),
    ])
    if (!database?.properties || !Object.values(database.properties).some(property => property.type === 'title')) {
      return res.status(400).json({ error: 'ValidationError', message: 'That database does not have an accessible title property.' })
    }
    const workspaceName = self.bot?.workspace_name || self.workspace_name || self.name || 'Notion workspace'
    db.saveNotionConnection(req.user.id, { apiKey, databaseId, workspaceName })
    return res.json({ success: true, workspaceName })
  } catch {
    return res.status(400).json({
      error: 'NotionConnectionError',
      message: 'Could not connect to Notion. Check the integration key and make sure the database is shared with the integration via Connections.',
    })
  }
})

router.get('/integrations/notion', (req, res) => {
  const connection = db.getNotionConnection(req.user.id, { apiKeyOnly: true })
  return res.json({ connected: connection.connected, workspaceName: connection.workspaceName || null })
})

router.delete('/integrations/notion', (req, res) => {
  return res.json(db.deleteNotionConnection(req.user.id))
})

router.post('/integrations/notion/export/:noteId', async (req, res) => {
  const note = db.getNote(req.user.id, req.params.noteId)
  if (!note || note.deletedAt || note.deleted_at) {
    return res.status(404).json({ error: 'NotFound', message: 'Note not found.' })
  }
  const connection = db.getNotionDatabaseConnection(req.user.id)
  const token = db.getNotionApiKey(req.user.id)
  if (!connection.connected || !token) {
    return res.status(400).json({ error: 'NotionNotConnected', message: 'Connect a Notion database in Settings first.' })
  }
  try {
    const database = await notion(token, `/databases/${encodeURIComponent(connection.databaseId)}`)
    const titleProperty = Object.entries(database.properties || {}).find(([, property]) => property.type === 'title')
    if (!titleProperty) throw new Error('The connected database has no title property.')
    const [propertyName] = titleProperty
    const page = await notion(token, '/pages', {
      method: 'POST',
      body: {
        parent: { database_id: connection.databaseId },
        properties: { [propertyName]: { title: [{ type: 'text', text: { content: note.title || 'Untitled' } }] } },
        children: toBlocks(note.body),
      },
    })
    return res.json({ success: true, url: page.url })
  } catch {
    return res.status(502).json({ error: 'NotionExportError', message: 'Could not export this note to Notion. Check the database connection and try again.' })
  }
})

router.post('/integrations/notion/import', async (req, res) => {
  const connection = db.getNotionDatabaseConnection(req.user.id)
  const token = db.getNotionApiKey(req.user.id)
  if (!connection.connected || !token) {
    return res.status(400).json({ error: 'NotionNotConnected', message: 'Connect a Notion database in Settings first.' })
  }
  try {
    let imported = 0
    let cursor
    do {
      const query = await notion(token, `/databases/${encodeURIComponent(connection.databaseId)}/query`, {
        method: 'POST',
        body: cursor ? { start_cursor: cursor } : {},
      })
      for (const page of query.results || []) {
        if (db.getNoteByNotionPageId(req.user.id, page.id)) continue
        const titleProperty = Object.values(page.properties || {}).find(property => property.type === 'title')
        const title = (titleProperty?.title || []).map(item => item.plain_text || '').join('').trim() || 'Untitled'
        const lines = []
        let blockCursor
        do {
          const suffix = blockCursor ? `?start_cursor=${encodeURIComponent(blockCursor)}` : ''
          const children = await notion(token, `/blocks/${encodeURIComponent(page.id)}/children${suffix}`)
          for (const block of children.results || []) {
            const blockData = block[block.type] || {}
            const richText = blockData.rich_text || blockData.title
            const content = Array.isArray(richText) ? richText : []
            const line = content.map(item => item.plain_text || '').join('')
            if (line) lines.push(line)
          }
          blockCursor = children.has_more ? children.next_cursor : null
        } while (blockCursor)
        db.createNote(req.user.id, { body: `# ${title}${lines.length ? `\n\n${lines.join('\n\n')}` : ''}`, notionPageId: page.id })
        imported += 1
      }
      cursor = query.has_more ? query.next_cursor : null
    } while (cursor)
    return res.json({ success: true, count: imported })
  } catch {
    return res.status(502).json({ error: 'NotionImportError', message: 'Could not import pages from Notion. Check the database connection and try again.' })
  }
})

// ── DOCUMENTS ──
router.get('/documents', (req, res) => {
  return res.json({ success: true, documents: db.listDocuments(req.user.id) })
})

router.post('/documents', (req, res) => {
  const data = req.body || {}
  const name = typeof data.fileName === 'string' && data.fileName.trim()
    ? data.fileName.trim()
    : (typeof data.name === 'string' ? data.name.trim() : '')
  if (!name) {
    return res.status(400).json({ error: 'ValidationError', message: 'A document name is required.' })
  }
  const document = db.createDocument(req.user.id, data)
  return res.status(201).json({ success: true, document })
})

router.delete('/documents/:id', (req, res) => {
  const deleted = db.deleteDocument(req.user.id, req.params.id)
  if (!deleted) return res.status(404).json({ error: 'NotFound', message: 'Document not found.' })
  return res.json({ success: true })
})

// ── RESEARCH HISTORY ──
router.get('/research', (req, res) => {
  return res.json({ success: true, history: db.listResearch(req.user.id) })
})

router.post('/research', (req, res) => {
  if (!req.body?.topic || typeof req.body.topic !== 'string') {
    return res.status(400).json({ error: 'ValidationError', message: 'A research topic is required.' })
  }
  const item = db.createResearch(req.user.id, req.body)
  return res.status(201).json({ success: true, item })
})

// ── VOICE SETTINGS ──
router.get('/voice', (req, res) => {
  try {
    const settings = db.getVoiceSettings(req.user.id)
    return res.json({ success: true, settings })
  } catch (err) {
    return res.status(500).json({ error: 'ServerError', message: err.message })
  }
})

router.post('/voice', (req, res) => {
  try {
    const settings = db.saveVoiceSettings(req.user.id, req.body || {})
    return res.json({ success: true, settings })
  } catch (err) {
    return res.status(500).json({ error: 'ServerError', message: err.message })
  }
})

// ── PRIVACY: EXPORT & DELETE ──
router.get('/user-data/export', (req, res) => {
  try {
    const exportData = db.exportUserData(req.user.id)
    res.setHeader('Content-Disposition', 'attachment; filename=willow-study-data.json')
    res.setHeader('Content-Type', 'application/json')
    return res.send(JSON.stringify(exportData, null, 2))
  } catch (err) {
    return res.status(500).json({ error: 'ServerError', message: err.message })
  }
})

router.delete('/user-data/delete', (req, res) => {
  try {
    const result = db.deleteUserData(req.user.id)
    return res.json(result)
  } catch (err) {
    return res.status(500).json({ error: 'ServerError', message: err.message })
  }
})

// ── PODS & FAMILY PLANS (U & I) ──
router.get('/pods', (req, res) => {
  try {
    const pods = db.getPods(req.user.id)
    return res.json({ success: true, pods })
  } catch (err) {
    return res.status(500).json({ error: 'ServerError', message: err.message })
  }
})

router.post('/pods', (req, res) => {
  try {
    const { name, description, isPrivate, userEmail, userName } = req.body || {}
    const pod = db.createPod(req.user.id, { name, description, isPrivate, userEmail, userName })
    return res.status(201).json({ success: true, pod })
  } catch (err) {
    return res.status(500).json({ error: 'ServerError', message: err.message })
  }
})

router.get('/pods/leaderboard', (req, res) => {
  try {
    const leaderboard = db.getLeaderboard()
    return res.json({ success: true, leaderboard })
  } catch (err) {
    return res.status(500).json({ error: 'ServerError', message: err.message })
  }
})

router.get('/pods/join/:code', (req, res) => {
  try {
    const pod = db.findPodByInviteCode(req.params.code)
    if (!pod) return res.status(404).json({ error: 'NotFound', message: 'Pod not found with that invite code.' })
    return res.json({ success: true, pod })
  } catch (err) {
    return res.status(500).json({ error: 'ServerError', message: err.message })
  }
})

router.post('/pods/join/:code', (req, res) => {
  try {
    const { userEmail, userName } = req.body || {}
    const pod = db.joinPod(req.user.id, req.params.code, { userEmail, userName })
    return res.json({ success: true, pod })
  } catch (err) {
    return res.status(400).json({ error: 'JoinError', message: err.message })
  }
})

router.get('/pods/:podId', (req, res) => {
  try {
    const pod = db.getPodById(req.params.podId)
    if (!pod) return res.status(404).json({ error: 'NotFound', message: 'Pod not found.' })
    return res.json({ success: true, pod })
  } catch (err) {
    return res.status(500).json({ error: 'ServerError', message: err.message })
  }
})

router.post('/pods/:podId/leave', (req, res) => {
  try {
    db.leavePod(req.user.id, req.params.podId)
    return res.json({ success: true, message: 'You have left the pod.' })
  } catch (err) {
    return res.status(500).json({ error: 'ServerError', message: err.message })
  }
})

export default router
