import { Router } from 'express'
import { randomBytes } from 'node:crypto'
import { db } from '../db.js'
import { requireAuth } from '../auth.js'
import {
  getGoogleOAuthConfig,
  exchangeGoogleCode,
  buildGoogleAuthorizationUrl
} from '../googleOAuth.js'

const router = Router()
const pendingCalendarAuth = new Map()

function calendarReturnUrl(status, origin, returnPath = '/onboarding') {
  const base = (origin || process.env.FRONTEND_URL || 'http://localhost:5174').replace(/\/$/, '')
  const safePath = returnPath && returnPath.startsWith('/') ? returnPath : `/${returnPath || 'onboarding'}`
  const url = new URL(safePath, base)
  url.searchParams.set('calendar', status)
  return url.toString()
}

// All study plan, time, and money routes require authentication
router.use((req, res, next) => {
  if (req.method === 'GET' && (req.path === '/calendar/callback' || req.path === '/calendar/callback/')) return next()
  return requireAuth(req, res, next)
})

// ── 1. ONBOARDING & STUDY PLAN ──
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

// ── 2. GOOGLE CALENDAR (calendar.freebusy only) ──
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

    let returnOrigin = (process.env.FRONTEND_URL || 'http://localhost:5174').replace(/\/$/, '')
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
      scope: 'openid email profile https://www.googleapis.com/auth/calendar.freebusy',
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
    return res.redirect(calendarReturnUrl('error', pending?.returnOrigin, pending?.returnPath))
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
    return res.redirect(calendarReturnUrl('error', pending?.returnOrigin, pending?.returnPath))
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
