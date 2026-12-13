import fs from 'node:fs'
import path from 'node:path'
import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto'
import { fileURLToPath } from 'node:url'
import { decrypt as decryptNotionToken, encrypt as encryptNotionToken } from './notion.js'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)
const DATA_DIR = path.resolve(__dirname, '../data')

function parse32ByteKey(encoded, envName) {
  const key = Buffer.from(encoded || '', 'base64url')
  if (key.length !== 32) {
    throw new Error(`${envName} must be a base64url-encoded 32-byte key.`)
  }
  return key
}

function calendarTokenKey() {
  return parse32ByteKey(process.env.GOOGLE_TOKEN_ENCRYPTION_KEY, 'GOOGLE_TOKEN_ENCRYPTION_KEY')
}

function notionTokenKey() {
  if (process.env.NOTION_TOKEN_ENCRYPTION_KEY) {
    return parse32ByteKey(process.env.NOTION_TOKEN_ENCRYPTION_KEY, 'NOTION_TOKEN_ENCRYPTION_KEY')
  }
  return parse32ByteKey(process.env.GOOGLE_TOKEN_ENCRYPTION_KEY, 'NOTION_TOKEN_ENCRYPTION_KEY or GOOGLE_TOKEN_ENCRYPTION_KEY')
}

export function assertCalendarTokenEncryptionKey() {
  calendarTokenKey()
}

function migrateEncryptedStore(storeHandle, keyFn) {
  const store = storeHandle.read()
  let changed = false
  for (const [userId, connection] of Object.entries(store)) {
    if (!connection?.connected) continue
    const encrypted = encryptConnectionTokens(connection, keyFn())
    if (encrypted.changed) {
      store[userId] = encrypted.connection
      changed = true
    }
  }
  if (changed) storeHandle.write(store)
}

export function migrateCalendarTokensAtRest() {
  migrateEncryptedStore(calendarStore, calendarTokenKey)
}

export function migrateDriveTokensAtRest() {
  migrateEncryptedStore(driveStore, calendarTokenKey)
}

export function migrateGoogleTasksTokensAtRest() {
  migrateEncryptedStore(googleTasksStore, calendarTokenKey)
}

export function migrateNotionTokensAtRest() {
  const store = notionStore.read()
  if (Object.keys(store).length === 0) return
  migrateEncryptedStore(notionStore, notionTokenKey)
}

function encryptToken(token, key) {
  if (!token) return null
  const iv = randomBytes(12)
  const cipher = createCipheriv('aes-256-gcm', key, iv)
  const ciphertext = Buffer.concat([cipher.update(token, 'utf8'), cipher.final()])
  return `enc:v1:${iv.toString('base64url')}:${cipher.getAuthTag().toString('base64url')}:${ciphertext.toString('base64url')}`
}

function decryptToken(token, key) {
  if (!token || !token.startsWith('enc:v1:')) return token || null
  const [, , ivText, tagText, ciphertextText] = token.split(':')
  const decipher = createDecipheriv('aes-256-gcm', key, Buffer.from(ivText, 'base64url'))
  decipher.setAuthTag(Buffer.from(tagText, 'base64url'))
  return Buffer.concat([
    decipher.update(Buffer.from(ciphertextText, 'base64url')),
    decipher.final(),
  ]).toString('utf8')
}

function encryptConnectionTokens(connection, key) {
  let changed = false
  const encrypted = { ...connection }
  for (const field of ['accessToken', 'refreshToken']) {
    const token = encrypted[field]
    if (token && !token.startsWith('enc:v1:')) {
      encrypted[field] = encryptToken(token, key)
      changed = true
    }
  }
  return { connection: encrypted, changed }
}

const encryptCalendarToken = (token) => encryptToken(token, calendarTokenKey())
const decryptCalendarToken = (token) => decryptToken(token, calendarTokenKey())
const encryptCalendarConnectionTokens = (connection) => encryptConnectionTokens(connection, calendarTokenKey())

if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true })
}

function getStore(filename, defaultVal) {
  const filePath = path.join(DATA_DIR, filename)
  if (!fs.existsSync(filePath)) {
    fs.writeFileSync(filePath, JSON.stringify(defaultVal, null, 2), 'utf-8')
  }
  return {
    read() {
      try {
        const raw = fs.readFileSync(filePath, 'utf-8')
        return JSON.parse(raw)
      } catch (err) {
        console.error(`Failed reading ${filename}:`, err)
        return defaultVal
      }
    },
    write(data) {
      const tempPath = `${filePath}.${Date.now()}.${Math.random().toString(36).slice(2, 6)}.tmp`
      try {
        fs.writeFileSync(tempPath, JSON.stringify(data, null, 2), 'utf-8')
        fs.renameSync(tempPath, filePath)
      } catch (err) {
        try {
          fs.writeFileSync(filePath, JSON.stringify(data, null, 2), 'utf-8')
        } catch (innerErr) {
          console.error(`Failed writing ${filename}:`, innerErr)
        }
      } finally {
        if (fs.existsSync(tempPath)) {
          try { fs.unlinkSync(tempPath) } catch {}
        }
      }
    }
  }
}

const usersStore = getStore('users.json', [])
const studyPlansStore = getStore('study_plans.json', {})
const budgetsStore = getStore('budgets.json', {})
const sessionsStore = getStore('study_sessions.json', [])
const expensesStore = getStore('expenses.json', [])
const calendarStore = getStore('calendar_tokens.json', {})
const googleTasksStore = getStore('google_tasks_tokens.json', {})
const driveStore = getStore('drive_tokens.json', {})
const notionStore = getStore('notion_tokens.json', {})
const inflightNotionRefreshes = new Map()
const podsStore = getStore('pods.json', [])
const podMembersStore = getStore('pod_members.json', [])
const podSessionsStore = getStore('pod_sessions.json', [])
const podAttendanceStore = getStore('pod_attendance.json', [])
const voiceSettingsStore = getStore('voice_settings.json', {})
const notesStore = getStore('notes.json', [])
const documentsStore = getStore('documents.json', [])
const researchStore = getStore('research.json', [])
const eventsStore = getStore('calendar_events.json', [])
const tasksStore = getStore('tasks.json', [])


export function deriveTitleAndSnippet(body = '') {
  const lines = String(body || '').split(/\r?\n/);
  let title = 'Untitled';
  let titleIdx = -1;

  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i].trim();
    if (raw.length > 0) {
      const stripped = raw.replace(/^#+\s*/, '').trim();
      title = stripped || 'Untitled';
      titleIdx = i;
      break;
    }
  }

  let snippet = '';
  if (titleIdx !== -1 && titleIdx < lines.length - 1) {
    const remaining = lines.slice(titleIdx + 1).map(l => l.trim()).filter(Boolean).join(' ');
    snippet = remaining.slice(0, 160);
  }

  return { title, snippet };
}

export const db = {
  // Users
  findUserByEmail(email) {
    if (!email) return null
    const normalized = email.trim().toLowerCase()
    const users = usersStore.read()
    return users.find(u => u.email?.toLowerCase() === normalized) || null
  },

  findUserById(id) {
    if (!id) return null
    const users = usersStore.read()
    return users.find(u => u.id === id) || null
  },

  setTelegramChatId(userId, chatId) {
    const users = usersStore.read()
    const user = users.find(u => u.id === userId)
    if (!user) return null
    user.telegramChatId = String(chatId)
    user.updatedAt = new Date().toISOString()
    usersStore.write(users)
    return user
  },

  findUserByTelegramChatId(chatId) {
    const target = String(chatId)
    return usersStore.read().find(user => user.telegramChatId === target) || null
  },

  createUser({ email, passwordHash, name, accountPurpose }) {
    const users = usersStore.read()
    const newUser = {
      id: `usr_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`,
      email: email.trim().toLowerCase(),
      name: name?.trim() || email.split('@')[0],
      accountPurpose,
      passwordHash,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    }
    users.push(newUser)
    usersStore.write(users)
    return newUser
  },

  createGuestUser() {
    const users = usersStore.read()
    const id = `guest_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`
    const guest = {
      id,
      email: `${id}@guest.willow.local`,
      name: 'Guest',
      authProvider: 'guest',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    }
    users.push(guest)
    usersStore.write(users)
    return guest
  },

  findOrCreateGoogleUser({ googleSub, email, name }) {
    const normalizedEmail = (email || '').trim().toLowerCase()
    const users = usersStore.read()
    let user = users.find(u => (googleSub && u.googleSub === googleSub) || (normalizedEmail && u.email?.toLowerCase() === normalizedEmail))
    if (user) {
      if (googleSub) user.googleSub = googleSub
      user.name = name?.trim() || user.name
      user.updatedAt = new Date().toISOString()
      usersStore.write(users)
      return user
    }
    user = {
      id: `usr_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`,
      googleSub,
      email: normalizedEmail,
      name: name?.trim() || (normalizedEmail ? normalizedEmail.split('@')[0] : 'User'),
      authProvider: 'google',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    }
    users.push(user)
    usersStore.write(users)
    return user
  },

  getAllUsersPublic() {
    const users = usersStore.read()
    return users.map(({ passwordHash, googleSub, ...rest }) => rest)
  },

  // 1. Study Plan & Onboarding Questions
  getStudyPlan(userId) {
    if (!userId) return null
    const plans = studyPlansStore.read()
    return plans[userId] || null
  },

  saveStudyPlan(userId, planData) {
    if (!userId) return null
    const plans = studyPlansStore.read()
    const current = plans[userId] || {}
    const updated = {
      ...current,
      ...planData,
      userId,
      onboardingCompleted: true,
      updatedAt: new Date().toISOString()
    }
    plans[userId] = updated
    studyPlansStore.write(plans)

    // Also update budget record if monthly budget provided
    if (planData.monthlyBudgetMinor !== undefined || planData.currency) {
      this.saveBudget(userId, {
        monthlyAmountMinor: planData.monthlyBudgetMinor ?? current.monthlyBudgetMinor ?? 0,
        currency: planData.currency || current.currency || 'USD'
      })
    }

    return updated
  },

  // Budgets
  getBudget(userId) {
    if (!userId) return null
    const budgets = budgetsStore.read()
    return budgets[userId] || { monthlyAmountMinor: 0, currency: 'USD' }
  },

  saveBudget(userId, { monthlyAmountMinor, currency }) {
    if (!userId) return null
    const budgets = budgetsStore.read()
    const updated = {
      userId,
      monthlyAmountMinor: Number(monthlyAmountMinor) || 0,
      currency: currency || 'USD',
      updatedAt: new Date().toISOString()
    }
    budgets[userId] = updated
    budgetsStore.write(budgets)
    return updated
  },

  // Student-owned calendar entries and tasks. Every lookup is scoped to its owner.
  listCalendarEvents(userId) {
    return eventsStore.read()
      .filter(event => event.userId === userId)
      .sort((a, b) => a.start.localeCompare(b.start))
  },

  getCalendarEvent(userId, id) {
    return eventsStore.read().find(event => event.userId === userId && event.id === id) || null
  },

  createCalendarEvent(userId, data = {}) {
    const events = eventsStore.read()
    const now = new Date().toISOString()
    const event = {
      id: data.id || `evt_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
      userId,
      title: String(data.title).trim(),
      description: String(data.description || '').trim(),
      type: data.type || 'class',
      start: data.start,
      end: data.end,
      courseId: data.courseId || null,
      recurrenceRule: data.recurrenceRule || null,
      source: data.source || 'manual',
      googleEventId: data.googleEventId || null,
      createdAt: now,
      updatedAt: now,
    }
    events.push(event)
    eventsStore.write(events)
    return event
  },

  updateCalendarEvent(userId, id, patch = {}) {
    const events = eventsStore.read()
    const event = events.find(item => item.userId === userId && item.id === id)
    if (!event) return null
    for (const field of ['title', 'description', 'type', 'start', 'end', 'courseId', 'recurrenceRule', 'source']) {
      if (patch[field] !== undefined) event[field] = patch[field]
    }
    event.updatedAt = new Date().toISOString()
    eventsStore.write(events)
    return event
  },

  deleteCalendarEvent(userId, id) {
    const events = eventsStore.read()
    const remaining = events.filter(item => !(item.userId === userId && item.id === id))
    if (remaining.length === events.length) return false
    eventsStore.write(remaining)
    const tasks = tasksStore.read()
    let changed = false
    for (const task of tasks) {
      if (task.userId === userId && task.eventId === id) {
        task.eventId = null
        task.updatedAt = new Date().toISOString()
        changed = true
      }
    }
    if (changed) tasksStore.write(tasks)
    return true
  },

  listTasks(userId) {
    return tasksStore.read()
      .filter(task => task.userId === userId)
      .sort((a, b) => (a.dueAt || '').localeCompare(b.dueAt || ''))
  },

  getTask(userId, id) {
    return tasksStore.read().find(task => task.userId === userId && task.id === id) || null
  },

  createTask(userId, data = {}) {
    const tasks = tasksStore.read()
    const now = new Date().toISOString()
    const task = {
      id: `task_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
      userId,
      eventId: data.eventId || null,
      title: String(data.title).trim(),
      dueAt: data.dueAt || null,
      effortEstimate: data.effortEstimate ?? null,
      priority: data.priority || 'medium',
      status: data.status || 'not_started',
      subtasks: Array.isArray(data.subtasks) ? data.subtasks : [],
      createdAt: now,
      updatedAt: now,
    }
    tasks.push(task)
    tasksStore.write(tasks)
    return task
  },

  updateTask(userId, id, patch = {}) {
    const tasks = tasksStore.read()
    const task = tasks.find(item => item.userId === userId && item.id === id)
    if (!task) return null
    for (const field of ['eventId', 'title', 'dueAt', 'effortEstimate', 'priority', 'status', 'subtasks']) {
      if (patch[field] !== undefined) task[field] = patch[field]
    }
    task.updatedAt = new Date().toISOString()
    tasksStore.write(tasks)
    return task
  },

  deleteTask(userId, id) {
    const tasks = tasksStore.read()
    const remaining = tasks.filter(item => !(item.userId === userId && item.id === id))
    if (remaining.length === tasks.length) return false
    tasksStore.write(remaining)
    return true
  },

  // 3. Time Tracking (study_sessions)
  getStudySessions(userId) {
    if (!userId) return []
    const sessions = sessionsStore.read()
    return sessions
      .filter(s => s.userId === userId)
      .sort((a, b) => new Date(b.startedAt) - new Date(a.startedAt))
  },

  addStudySession(userId, { startedAt, minutes, subject, source = 'manual' }) {
    if (!userId) return null
    const sessions = sessionsStore.read()
    const newSession = {
      id: `sess_${Date.now()}_${Math.random().toString(36).substring(2, 8)}`,
      userId,
      startedAt: startedAt ? new Date(startedAt).toISOString() : new Date().toISOString(),
      minutes: Math.max(1, Math.round(Number(minutes) || 1)),
      subject: (subject || 'General Study').trim(),
      source: ['timer', 'manual', 'calendar'].includes(source) ? source : 'manual',
      createdAt: new Date().toISOString()
    }
    sessions.push(newSession)
    sessionsStore.write(sessions)
    return newSession
  },

  deleteStudySession(userId, sessionId) {
    const sessions = sessionsStore.read()
    const filtered = sessions.filter(s => !(s.id === sessionId && s.userId === userId))
    sessionsStore.write(filtered)
    return true
  },

  // 4. Money Tracking (expenses)
  getExpenses(userId) {
    if (!userId) return []
    const expenses = expensesStore.read()
    return expenses
      .filter(e => e.userId === userId)
      .sort((a, b) => new Date(b.spentOn) - new Date(a.spentOn))
  },

  addExpense(userId, { amountMinor, currency, category, spentOn, note }) {
    if (!userId) return null
    const validCategories = ['books', 'courses', 'internet data', 'printing', 'transport', 'other']
    const expenses = expensesStore.read()
    const newExpense = {
      id: `exp_${Date.now()}_${Math.random().toString(36).substring(2, 8)}`,
      userId,
      amountMinor: Math.max(0, Math.round(Number(amountMinor) || 0)),
      currency: (currency || 'USD').toUpperCase(),
      category: validCategories.includes(category) ? category : 'other',
      spentOn: spentOn ? new Date(spentOn).toISOString().split('T')[0] : new Date().toISOString().split('T')[0],
      note: (note || '').trim(),
      createdAt: new Date().toISOString()
    }
    expenses.push(newExpense)
    expensesStore.write(expenses)
    return newExpense
  },

  deleteExpense(userId, expenseId) {
    const expenses = expensesStore.read()
    const filtered = expenses.filter(e => !(e.id === expenseId && e.userId === userId))
    expensesStore.write(filtered)
    return true
  },

  // 2. Google Calendar Integration
  getCalendarConnection(userId) {
    if (!userId) return { connected: false }
    const store = calendarStore.read()
    const conn = store[userId]
    if (!conn || !conn.connected) {
      return { connected: false }
    }
    return {
      connected: true,
      scope: 'https://www.googleapis.com/auth/calendar.events.readonly',
      connectedAt: conn.connectedAt,
      lastSync: conn.lastSync || null
    }
  },

  saveCalendarConnection(userId, { accessToken, refreshToken, expiry }) {
    if (!userId) return
    const store = calendarStore.read()
    const existing = store[userId] || {}
    store[userId] = {
      connected: true,
      accessToken: encryptCalendarToken(accessToken),
      refreshToken: encryptCalendarToken(refreshToken || decryptCalendarToken(existing.refreshToken)),
      expiry,
      connectedAt: existing.connectedAt || new Date().toISOString(),
      lastSync: new Date().toISOString()
    }
    calendarStore.write(store)
    return { connected: true }
  },

  async getValidCalendarAccessToken(userId) {
    if (!userId) return null
    const store = calendarStore.read()
    const conn = store[userId]
    if (!conn || !conn.connected) return null
    const accessToken = decryptCalendarToken(conn.accessToken)
    const refreshToken = decryptCalendarToken(conn.refreshToken)
    const encryptedTokens = encryptCalendarConnectionTokens(conn)
    if (encryptedTokens.changed) {
      conn.accessToken = encryptedTokens.connection.accessToken
      conn.refreshToken = encryptedTokens.connection.refreshToken
      store[userId] = encryptedTokens.connection
      calendarStore.write(store)
    }
    if (conn.expiry && conn.expiry > Date.now() + 60000 && conn.accessToken) {
      return accessToken
    }
    if (!refreshToken) return accessToken
    try {
      const { getGoogleOAuthConfig } = await import('./googleOAuth.js')
      const { clientId, clientSecret, tokenUri } = getGoogleOAuthConfig()
      const res = await fetch(tokenUri, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          client_id: clientId,
          client_secret: clientSecret,
          refresh_token: refreshToken,
          grant_type: 'refresh_token',
        })
      })
      const data = await res.json()
      if (data.access_token) {
        conn.accessToken = encryptCalendarToken(data.access_token)
        conn.expiry = Date.now() + (Number(data.expires_in) || 3600) * 1000
        conn.lastSync = new Date().toISOString()
        store[userId] = conn
        calendarStore.write(store)
        return data.access_token
      }
    } catch (err) {
      console.error('Failed refreshing Google Calendar token:', err)
    }
    return accessToken
  },

  disconnectCalendar(userId) {
    if (!userId) return
    const store = calendarStore.read()
    delete store[userId]
    calendarStore.write(store)
    return { connected: false }
  },

  // Google Tasks Integration (tasks.readonly scope, encrypted at rest like Calendar tokens)
  getGoogleTasksConnection(userId) {
    if (!userId) return { connected: false }
    const conn = googleTasksStore.read()[userId]
    if (!conn || !conn.connected) return { connected: false }
    return {
      connected: true,
      scope: 'https://www.googleapis.com/auth/tasks.readonly',
      expiresAt: conn.expiry ? new Date(conn.expiry).toISOString() : null,
      connectedAt: conn.connectedAt,
      lastSync: conn.lastSync || null,
    }
  },

  saveGoogleTasksConnection(userId, { accessToken, refreshToken, expiry }) {
    if (!userId) return
    const store = googleTasksStore.read()
    const existing = store[userId] || {}
    store[userId] = {
      connected: true,
      accessToken: encryptCalendarToken(accessToken),
      refreshToken: encryptCalendarToken(refreshToken || decryptCalendarToken(existing.refreshToken)),
      expiry,
      connectedAt: existing.connectedAt || new Date().toISOString(),
      lastSync: new Date().toISOString(),
    }
    googleTasksStore.write(store)
    return { connected: true }
  },

  async getValidGoogleTasksAccessToken(userId) {
    if (!userId) return null
    const store = googleTasksStore.read()
    const conn = store[userId]
    if (!conn || !conn.connected) return null
    const accessToken = decryptCalendarToken(conn.accessToken)
    const refreshToken = decryptCalendarToken(conn.refreshToken)
    const encryptedTokens = encryptCalendarConnectionTokens(conn)
    if (encryptedTokens.changed) {
      conn.accessToken = encryptedTokens.connection.accessToken
      conn.refreshToken = encryptedTokens.connection.refreshToken
      store[userId] = encryptedTokens.connection
      googleTasksStore.write(store)
    }
    if (conn.expiry && conn.expiry > Date.now() + 60000 && conn.accessToken) {
      return accessToken
    }
    if (!refreshToken) return accessToken
    try {
      const { refreshGoogleAccessToken } = await import('./googleOAuth.js')
      const data = await refreshGoogleAccessToken(refreshToken)
      conn.accessToken = encryptCalendarToken(data.access_token)
      conn.expiry = Date.now() + (Number(data.expires_in) || 3600) * 1000
      conn.lastSync = new Date().toISOString()
      store[userId] = conn
      googleTasksStore.write(store)
      return data.access_token
    } catch (err) {
      console.error('Failed refreshing Google Tasks token:', err.message)
      const reauthErr = new Error('Google Tasks authorization expired or was revoked. Please reconnect Google Tasks.')
      reauthErr.code = 'GOOGLE_TASKS_REAUTH_REQUIRED'
      reauthErr.status = 401
      throw reauthErr
    }
  },

  disconnectGoogleTasks(userId) {
    if (!userId) return { connected: false }
    const store = googleTasksStore.read()
    delete store[userId]
    googleTasksStore.write(store)
    return { connected: false }
  },

  // Notion Public OAuth Connection (encrypted per-user tokens + refresh token rotation)
  getNotionConnection(userId, { apiKeyOnly = false } = {}) {
    if (apiKeyOnly) return this.getNotionDatabaseConnection(userId)
    if (!userId) return { connected: false }
    const store = notionStore.read()
    const conn = store[userId]
    if (!conn || !conn.connected) {
      return { connected: false }
    }
    return {
      connected: true,
      workspaceId: conn.workspaceId || null,
      workspaceName: conn.workspaceName || null,
      workspaceIcon: conn.workspaceIcon || null,
      botId: conn.botId || null,
      ownerName: conn.ownerName || null,
      ownerEmail: conn.ownerEmail || null,
      hasRefreshToken: Boolean(conn.refreshToken),
      expiresAt: conn.expiresAt || null,
      needsReauth: Boolean(conn.needsReauth),
      connectedAt: conn.connectedAt,
      lastSync: conn.lastSync || null,
    }
  },

  getNotionDatabaseConnection(userId) {
    if (!userId) return { connected: false }
    const connection = notionStore.read()[userId]?.apiKeyConnection
    if (!connection?.tokenEnc || !connection.databaseId) return { connected: false }
    return {
      connected: true,
      databaseId: connection.databaseId,
      workspaceName: connection.workspaceName || 'Notion workspace',
      connectedAt: connection.connectedAt,
    }
  },

  getNotionApiKey(userId) {
    if (!userId) return null
    const connection = notionStore.read()[userId]?.apiKeyConnection
    if (!connection?.tokenEnc) return null
    return decryptNotionToken(connection.tokenEnc)
  },

  saveNotionDatabaseConnection(userId, { apiKey, databaseId, workspaceName }) {
    if (!userId) return null
    const store = notionStore.read()
    const existing = store[userId] || {}
    existing.apiKeyConnection = {
      tokenEnc: encryptNotionToken(apiKey),
      databaseId,
      workspaceName: workspaceName || 'Notion workspace',
      connectedAt: new Date().toISOString(),
    }
    store[userId] = existing
    notionStore.write(store)
    return this.getNotionDatabaseConnection(userId)
  },

  deleteNotionConnection(userId) {
    if (!userId) return { connected: false }
    const store = notionStore.read()
    if (store[userId]) {
      delete store[userId].apiKeyConnection
      if (!store[userId].connected) delete store[userId]
      notionStore.write(store)
    }
    return { connected: false }
  },

  saveNotionConnection(userId, tokenPayload = {}) {
    if (!userId) return null
    if (typeof tokenPayload.apiKey === 'string') {
      return this.saveNotionDatabaseConnection(userId, tokenPayload)
    }
    const key = notionTokenKey()
    const store = notionStore.read()
    const existing = store[userId] || {}
    const existingRefreshToken = existing.refreshToken ? decryptToken(existing.refreshToken, key) : null
    const nextRefreshToken = tokenPayload.refresh_token || existingRefreshToken || null
    const expiresInSeconds = Number(tokenPayload.expires_in)
    const expiresAt = Number.isFinite(expiresInSeconds) && expiresInSeconds > 0
      ? Date.now() + expiresInSeconds * 1000
      : null

    const ownerUser = tokenPayload.owner?.user || {}
    store[userId] = {
      apiKeyConnection: existing.apiKeyConnection,
      connected: true,
      accessToken: encryptToken(tokenPayload.access_token, key),
      refreshToken: encryptToken(nextRefreshToken, key),
      expiresAt,
      workspaceId: tokenPayload.workspace_id || existing.workspaceId || null,
      workspaceName: tokenPayload.workspace_name || existing.workspaceName || null,
      workspaceIcon: tokenPayload.workspace_icon ?? existing.workspaceIcon ?? null,
      botId: tokenPayload.bot_id || existing.botId || null,
      ownerName: ownerUser.name || existing.ownerName || null,
      ownerEmail: ownerUser.person?.email || existing.ownerEmail || null,
      needsReauth: false,
      connectedAt: existing.connectedAt || new Date().toISOString(),
      lastSync: new Date().toISOString(),
    }
    notionStore.write(store)
    return this.getNotionConnection(userId)
  },

  async getValidNotionAccessToken(userId, { forceRefresh = false } = {}) {
    if (!userId) return null
    const key = notionTokenKey()
    const store = notionStore.read()
    const conn = store[userId]
    if (!conn || !conn.connected) return null

    const encrypted = encryptConnectionTokens(conn, key)
    if (encrypted.changed) {
      store[userId] = encrypted.connection
      notionStore.write(store)
    }

    const accessToken = decryptToken(store[userId].accessToken, key)
    const refreshToken = decryptToken(store[userId].refreshToken, key)
    const isExpiring = Boolean(conn.expiresAt && conn.expiresAt <= Date.now() + 60000)

    if (!forceRefresh && accessToken && !isExpiring) {
      return accessToken
    }

    if (!refreshToken) {
      if (forceRefresh) {
        const err = new Error('Notion connection requires re-authorization.')
        err.code = 'NOTION_REAUTH_REQUIRED'
        err.status = 401
        throw err
      }
      return accessToken
    }

    // Serialize refreshes per user so Notion refresh-token rotation cannot race.
    if (inflightNotionRefreshes.has(userId)) {
      return inflightNotionRefreshes.get(userId)
    }

    const refreshPromise = (async () => {
      try {
        const { refreshNotionToken } = await import('./notionOAuth.js')
        const refreshed = await refreshNotionToken(refreshToken)
        this.saveNotionConnection(userId, refreshed)
        return refreshed.access_token
      } catch (err) {
        if (err.oauthError === 'invalid_grant' || err.status === 400 || err.status === 401) {
          const currentStore = notionStore.read()
          if (currentStore[userId]) {
            currentStore[userId].needsReauth = true
            notionStore.write(currentStore)
          }
          const reauthErr = new Error('Notion authorization expired or was revoked. Please reconnect Notion.')
          reauthErr.code = 'NOTION_REAUTH_REQUIRED'
          reauthErr.status = 401
          throw reauthErr
        }
        throw err
      } finally {
        inflightNotionRefreshes.delete(userId)
      }
    })()

    inflightNotionRefreshes.set(userId, refreshPromise)
    return refreshPromise
  },

  async withNotionAccessToken(userId, fn) {
    const token = await this.getValidNotionAccessToken(userId)
    if (!token) {
      const err = new Error('Notion workspace is not connected.')
      err.code = 'NOTION_NOT_CONNECTED'
      err.status = 401
      throw err
    }

    try {
      return await fn(token)
    } catch (err) {
      if (err.status === 401) {
        const freshToken = await this.getValidNotionAccessToken(userId, { forceRefresh: true })
        return fn(freshToken)
      }
      throw err
    }
  },

  disconnectNotion(userId) {
    if (!userId) return
    const store = notionStore.read()
    if (store[userId]) {
      delete store[userId].connected
      delete store[userId].accessToken
      delete store[userId].refreshToken
      delete store[userId].expiresAt
      delete store[userId].workspaceId
      delete store[userId].workspaceName
      delete store[userId].workspaceIcon
      delete store[userId].botId
      delete store[userId].ownerName
      delete store[userId].ownerEmail
      delete store[userId].needsReauth
      delete store[userId].connectedAt
      delete store[userId].lastSync
      if (!store[userId].apiKeyConnection) delete store[userId]
    }
    notionStore.write(store)
    return { connected: false }
  },

  // Voice Settings & State
  getVoiceSettings(userId) {
    if (!userId) return {
      showMicButton: true,
      showReadAloud: true,
      voice: '',
      speed: 1.0,
      language: 'en-US',
      voiceEngine: 'browser'
    }
    const store = voiceSettingsStore.read()
    return store[userId] || {
      showMicButton: true,
      showReadAloud: true,
      voice: '',
      speed: 1.0,
      language: 'en-US',
      voiceEngine: 'browser'
    }
  },

  saveVoiceSettings(userId, settings) {
    if (!userId) return null
    const store = voiceSettingsStore.read()
    const current = store[userId] || {}
    store[userId] = {
      ...current,
      ...settings,
      voiceEngine: settings.voiceEngine || current.voiceEngine || 'browser',
      updatedAt: new Date().toISOString()
    }
    voiceSettingsStore.write(store)
    return store[userId]
  },

  // Notes and research records for backend-authenticated users
  deriveTitleAndSnippet(body) {
    return deriveTitleAndSnippet(body)
  },

  validateCourseAndSession(userId, courseId, sessionId) {
    if (sessionId) {
      const sessions = sessionsStore.read()
      const session = sessions.find(s => s.id === sessionId)
      if (session && session.userId !== userId) {
        return false
      }
    }
    if (courseId) {
      const events = eventsStore.read()
      const otherUserEvent = events.find(e => (e.id === courseId || e.courseId === courseId) && e.userId !== userId)
      if (otherUserEvent) {
        const userHasCourse = events.some(e => (e.id === courseId || e.courseId === courseId) && e.userId === userId)
        if (!userHasCourse) return false
      }
    }
    return true
  },

  listNotes(userId, { courseId, q, trash } = {}) {
    const isTrash = trash === true || trash === 'true' || trash === '1'
    let notes = notesStore.read()

    // 30 days purge for soft-deleted trash
    if (isTrash) {
      const thirtyDaysAgo = Date.now() - 30 * 24 * 60 * 60 * 1000
      const beforeCount = notes.length
      notes = notes.filter(note => {
        if (note.userId === userId && (note.deletedAt || note.deleted_at)) {
          const dt = new Date(note.deletedAt || note.deleted_at).getTime()
          if (!isNaN(dt) && dt < thirtyDaysAgo) {
            return false // purge
          }
        }
        return true
      })
      if (notes.length !== beforeCount) {
        notesStore.write(notes)
      }
    }

    return notes
      .filter(note => {
        if (note.userId !== userId) return false
        const isDeleted = Boolean(note.deletedAt || note.deleted_at)
        if (isTrash ? !isDeleted : isDeleted) return false

        const cId = courseId || null
        if (cId && (note.courseId !== cId && note.course_id !== cId)) return false

        if (q && typeof q === 'string' && q.trim()) {
          const query = q.toLowerCase().trim()
          const text = (note.body || '').toLowerCase()
          if (!text.includes(query)) return false
        }
        return true
      })
      .map(note => {
        const { title, snippet } = deriveTitleAndSnippet(note.body)
        return {
          id: note.id,
          userId: note.userId,
          user_id: note.userId,
          courseId: note.courseId || note.course_id || null,
          course_id: note.courseId || note.course_id || null,
          sessionId: note.sessionId || note.session_id || null,
          session_id: note.sessionId || note.session_id || null,
          body: note.body || '',
          pinned: Boolean(note.pinned),
          createdAt: note.createdAt || note.created_at,
          created_at: note.createdAt || note.created_at,
          updatedAt: note.updatedAt || note.updated_at,
          updated_at: note.updatedAt || note.updated_at,
          deletedAt: note.deletedAt || note.deleted_at || null,
          deleted_at: note.deletedAt || note.deleted_at || null,
          notionPageId: note.notionPageId || null,
          title,
          snippet,
        }
      })
      .sort((a, b) => {
        const aPinned = a.pinned ? 1 : 0
        const bPinned = b.pinned ? 1 : 0
        if (aPinned !== bPinned) return bPinned - aPinned
        return (b.updatedAt || '').localeCompare(a.updatedAt || '')
      })
  },

  getNote(userId, id) {
    const notes = notesStore.read()
    const note = notes.find(item => item.userId === userId && item.id === id)
    if (!note) return null
    const { title, snippet } = deriveTitleAndSnippet(note.body)
    return {
      id: note.id,
      userId: note.userId,
      user_id: note.userId,
      courseId: note.courseId || note.course_id || null,
      course_id: note.courseId || note.course_id || null,
      sessionId: note.sessionId || note.session_id || null,
      session_id: note.sessionId || note.session_id || null,
      body: note.body || '',
      pinned: Boolean(note.pinned),
      createdAt: note.createdAt || note.created_at,
      created_at: note.createdAt || note.created_at,
      updatedAt: note.updatedAt || note.updated_at,
      updated_at: note.updatedAt || note.updated_at,
      deletedAt: note.deletedAt || note.deleted_at || null,
      deleted_at: note.deletedAt || note.deleted_at || null,
      notionPageId: note.notionPageId || null,
      title,
      snippet,
    }
  },

  createNote(userId, data = {}) {
    const notes = notesStore.read()
    const now = new Date().toISOString()
    const courseId = data.course_id !== undefined ? data.course_id : (data.courseId || null)
    const sessionId = data.session_id !== undefined ? data.session_id : (data.sessionId || null)

    const note = {
      id: `note_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
      userId,
      courseId: courseId || null,
      sessionId: sessionId || null,
      body: String(data.body || ''),
      pinned: Boolean(data.pinned),
      notionPageId: data.notionPageId || null,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
    }
    notes.push(note)
    notesStore.write(notes)
    const { title, snippet } = deriveTitleAndSnippet(note.body)
    return {
      id: note.id,
      userId: note.userId,
      user_id: note.userId,
      courseId: note.courseId,
      course_id: note.courseId,
      sessionId: note.sessionId,
      session_id: note.sessionId,
      body: note.body,
      pinned: note.pinned,
      notionPageId: note.notionPageId,
      createdAt: note.createdAt,
      created_at: note.createdAt,
      updatedAt: note.updatedAt,
      updated_at: note.updatedAt,
      deletedAt: null,
      deleted_at: null,
      title,
      snippet,
    }
  },

  getNoteByNotionPageId(userId, notionPageId) {
    if (!userId || !notionPageId) return null
    const note = notesStore.read().find(item => item.userId === userId && item.notionPageId === notionPageId)
    return note ? this.getNote(userId, note.id) : null
  },

  updateNote(userId, id, patch = {}) {
    const notes = notesStore.read()
    const note = notes.find(item => item.userId === userId && item.id === id)
    if (!note) return null

    if (patch.body !== undefined) note.body = String(patch.body)
    if (patch.pinned !== undefined) note.pinned = Boolean(patch.pinned)
    if (patch.course_id !== undefined) note.courseId = patch.course_id || null
    if (patch.courseId !== undefined) note.courseId = patch.courseId || null
    if (patch.session_id !== undefined) note.sessionId = patch.session_id || null
    if (patch.sessionId !== undefined) note.sessionId = patch.sessionId || null

    note.updatedAt = new Date().toISOString()
    notesStore.write(notes)

    const { title, snippet } = deriveTitleAndSnippet(note.body)
    return {
      id: note.id,
      userId: note.userId,
      user_id: note.userId,
      courseId: note.courseId || null,
      course_id: note.courseId || null,
      sessionId: note.sessionId || null,
      session_id: note.sessionId || null,
      body: note.body || '',
      pinned: Boolean(note.pinned),
      createdAt: note.createdAt || note.created_at,
      created_at: note.createdAt || note.created_at,
      updatedAt: note.updatedAt,
      updated_at: note.updatedAt,
      deletedAt: note.deletedAt || null,
      deleted_at: note.deletedAt || null,
      title,
      snippet,
    }
  },

  softDeleteNote(userId, id) {
    const notes = notesStore.read()
    const note = notes.find(item => item.userId === userId && item.id === id)
    if (!note) return null
    const now = new Date().toISOString()
    note.deletedAt = now
    note.updatedAt = now
    notesStore.write(notes)
    return note
  },

  restoreNote(userId, id) {
    const notes = notesStore.read()
    const note = notes.find(item => item.userId === userId && item.id === id)
    if (!note) return null
    note.deletedAt = null
    note.updatedAt = new Date().toISOString()
    notesStore.write(notes)
    const { title, snippet } = deriveTitleAndSnippet(note.body)
    return {
      id: note.id,
      userId: note.userId,
      user_id: note.userId,
      courseId: note.courseId || null,
      course_id: note.courseId || null,
      sessionId: note.sessionId || null,
      session_id: note.sessionId || null,
      body: note.body || '',
      pinned: Boolean(note.pinned),
      createdAt: note.createdAt || note.created_at,
      created_at: note.createdAt || note.created_at,
      updatedAt: note.updatedAt,
      updated_at: note.updatedAt,
      deletedAt: null,
      deleted_at: null,
      title,
      snippet,
    }
  },

  permanentDeleteNote(userId, id) {
    const notes = notesStore.read()
    const filtered = notes.filter(note => !(note.userId === userId && note.id === id))
    notesStore.write(filtered)
    return filtered.length !== notes.length
  },

  listDocuments(userId) {
    return documentsStore.read()
      .filter(doc => doc.userId === userId)
      .sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')))
  },

  createDocument(userId, data = {}) {
    const documents = documentsStore.read()
    const now = new Date().toISOString()
    const doc = {
      id: `doc_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
      userId,
      name: String(data.name || data.fileName || 'Untitled').trim().slice(0, 180),
      fileName: String(data.fileName || data.name || 'Untitled').trim().slice(0, 240),
      fileType: String(data.fileType || '').slice(0, 120),
      fileSize: Math.max(0, Number(data.fileSize) || 0),
      textPreview: typeof data.textPreview === 'string' ? data.textPreview.slice(0, 65536) : null,
      createdAt: now,
      updatedAt: now,
    }
    documents.unshift(doc)
    documentsStore.write(documents)
    return doc
  },

  deleteDocument(userId, id) {
    const documents = documentsStore.read()
    const filtered = documents.filter(doc => !(doc.userId === userId && doc.id === id))
    documentsStore.write(filtered)
    return filtered.length !== documents.length
  },

  listResearch(userId) {
    return researchStore.read().filter(item => item.userId === userId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  },

  createResearch(userId, data = {}) {
    const history = researchStore.read()
    const item = {
      id: `research_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
      userId,
      topic: String(data.topic || '').slice(0, 500),
      result: data.result && typeof data.result === 'object' ? data.result : {},
      createdAt: new Date().toISOString(),
    }
    history.push(item)
    researchStore.write(history)
    return item
  },

  // Pods and U & I Family Plans
  getPods(userId) {
    const pods = podsStore.read()
    const members = podMembersStore.read()
    // Find all pods where this user is a member
    const userPodIds = members.filter(m => m.userId === userId).map(m => m.podId)
    return pods
      .filter(p => userPodIds.includes(p.id) || (!p.isPrivate && p.memberIds?.includes(userId)))
      .map(p => {
        const podMems = members.filter(m => m.podId === p.id)
        return {
          ...p,
          memberCount: podMems.length,
          members: podMems
        }
      })
  },

  getPodById(podId) {
    const pods = podsStore.read()
    const pod = pods.find(p => p.id === podId)
    if (!pod) return null
    const members = podMembersStore.read().filter(m => m.podId === podId)
    const sessions = podSessionsStore.read().filter(s => s.podId === podId)
    return { ...pod, members, sessions }
  },

  findPodByInviteCode(code) {
    if (!code) return null
    const pods = podsStore.read()
    const normalized = code.trim().toUpperCase()
    return pods.find(p => p.inviteCode?.toUpperCase() === normalized) || null
  },

  createPod(userId, { name, description, isPrivate = true, userEmail, userName }) {
    const pods = podsStore.read()
    const members = podMembersStore.read()
    const nextNum = pods.length + 1
    const podNumber = `POD-${String(nextNum).padStart(4, '0')}`
    const inviteCode = Math.random().toString(36).substring(2, 8).toUpperCase()
    const podId = `pod_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`

    const newPod = {
      id: podId,
      podNumber,
      name: (name || 'Study Pod').trim(),
      description: (description || '').trim(),
      inviteCode,
      isPrivate: Boolean(isPrivate),
      memberIds: [userId],
      createdAt: new Date().toISOString()
    }
    pods.push(newPod)
    podsStore.write(pods)

    // Add creator as member
    const newMember = {
      id: `mem_${Date.now()}`,
      podId,
      userId,
      email: userEmail || '',
      username: userName || 'Student',
      joinedAt: new Date().toISOString(),
      dailyStreak: 3,
      graceSkipsUsed: 0
    }
    members.push(newMember)
    podMembersStore.write(members)

    return { ...newPod, members: [newMember] }
  },

  joinPod(userId, inviteCode, { userEmail, userName }) {
    const pod = this.findPodByInviteCode(inviteCode)
    if (!pod) {
      throw new Error('Invalid or expired pod invite code.')
    }
    const members = podMembersStore.read()
    const currentPodMembers = members.filter(m => m.podId === pod.id)
    if (currentPodMembers.length >= 15) {
      throw new Error('This pod is full (maximum 15 students).')
    }
    const alreadyMember = currentPodMembers.find(m => m.userId === userId)
    if (alreadyMember) {
      return pod
    }

    const newMember = {
      id: `mem_${Date.now()}`,
      podId: pod.id,
      userId,
      email: userEmail || '',
      username: userName || 'Student',
      joinedAt: new Date().toISOString(),
      dailyStreak: 1,
      graceSkipsUsed: 0
    }
    members.push(newMember)
    podMembersStore.write(members)

    const pods = podsStore.read()
    const podIndex = pods.findIndex(p => p.id === pod.id)
    if (podIndex >= 0) {
      if (!pods[podIndex].memberIds.includes(userId)) {
        pods[podIndex].memberIds.push(userId)
        podsStore.write(pods)
      }
    }

    return { ...pod, members: [...currentPodMembers, newMember] }
  },

  leavePod(userId, podId) {
    const members = podMembersStore.read()
    const filteredMembers = members.filter(m => !(m.podId === podId && m.userId === userId))
    podMembersStore.write(filteredMembers)

    const pods = podsStore.read()
    const pod = pods.find(p => p.id === podId)
    if (pod) {
      pod.memberIds = pod.memberIds.filter(id => id !== userId)
      podsStore.write(pods)
    }
    return true
  },

  getLeaderboard() {
    const pods = podsStore.read().filter(p => !p.isPrivate)
    const members = podMembersStore.read()
    return pods.map((p, idx) => {
      const pMems = members.filter(m => m.podId === p.id)
      const totalStreak = pMems.reduce((acc, m) => acc + (m.dailyStreak || 0), 0)
      const points = totalStreak * 150 + pMems.length * 50
      return {
        podId: p.id,
        podNumber: p.podNumber,
        name: p.name,
        membersCount: pMems.length,
        points,
        rank: idx + 1,
        bonusStreak: Math.min(5, Math.floor(points / 300))
      }
    }).sort((a, b) => b.points - a.points).map((item, idx) => ({ ...item, rank: idx + 1 }))
  },

  // Privacy & Data Rights: Export & Delete All User Data
  exportUserData(userId) {
    return {
      exportedAt: new Date().toISOString(),
      userId,
      studyPlan: this.getStudyPlan(userId),
      budget: this.getBudget(userId),
      studySessions: this.getStudySessions(userId),
      expenses: this.getExpenses(userId),
      calendarConnection: this.getCalendarConnection(userId),
      notionConnection: this.getNotionConnection(userId),
      voiceSettings: this.getVoiceSettings(userId),
      notes: this.listNotes(userId),
      documents: this.listDocuments(userId),
      researchHistory: this.listResearch(userId),
      calendarEvents: this.listCalendarEvents(userId),
      tasks: this.listTasks(userId)
    }
  },

  deleteUserData(userId) {
    // 1. Delete study plan
    const plans = studyPlansStore.read()
    delete plans[userId]
    studyPlansStore.write(plans)

    // 2. Delete budget
    const budgets = budgetsStore.read()
    delete budgets[userId]
    budgetsStore.write(budgets)

    // 3. Delete sessions
    const sessions = sessionsStore.read().filter(s => s.userId !== userId)
    sessionsStore.write(sessions)

    // 4. Delete expenses
    const expenses = expensesStore.read().filter(e => e.userId !== userId)
    expensesStore.write(expenses)

    // 5. Delete calendar & Notion connections
    this.disconnectCalendar(userId)
    this.disconnectGoogleTasks(userId)
    this.disconnectNotion(userId)
    this.deleteNotionConnection(userId)

    // 6. Delete voice
    const voice = voiceSettingsStore.read()
    delete voice[userId]
    voiceSettingsStore.write(voice)

    notesStore.write(notesStore.read().filter(note => note.userId !== userId))
    documentsStore.write(documentsStore.read().filter(doc => doc.userId !== userId))
    researchStore.write(researchStore.read().filter(item => item.userId !== userId))
    eventsStore.write(eventsStore.read().filter(event => event.userId !== userId))
    tasksStore.write(tasksStore.read().filter(task => task.userId !== userId))

    // 7. Remove from pods
    const members = podMembersStore.read().filter(m => m.userId !== userId)
    podMembersStore.write(members)

    return { success: true, message: 'All personal study and financial data wiped.' }
  }
}
