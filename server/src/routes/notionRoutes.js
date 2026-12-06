import { Router } from 'express'
import { rateLimit } from 'express-rate-limit'
import { randomBytes } from 'node:crypto'
import { requireAuth } from '../auth.js'
import { db } from '../db.js'
import {
  buildNotionAuthorizationUrl,
  exchangeNotionCode,
  fetchNotionSelf,
  getNotionOAuthConfig,
} from '../notionOAuth.js'
import {
  createComment,
  getMeetingNoteDetails,
  importMeetingNoteByUri,
  listComments,
  listMeetingNotes,
} from '../notionService.js'

const router = Router()
const notionThreads = new Map()
const pendingNotionAuth = new Map()
const chatLimiter = rateLimit({ windowMs: 60 * 1000, limit: 10, standardHeaders: 'draft-8', legacyHeaders: false })
const oauthLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 30, standardHeaders: 'draft-8', legacyHeaders: false })
const notionVersion = '2025-09-03'

function getAgentConfig() {
  const token = process.env.NOTION_API_TOKEN?.trim()
  const agentId = process.env.NOTION_AGENT_ID?.trim()
  return { token, agentId, configured: Boolean(token && agentId) }
}

function getOAuthAvailability() {
  try {
    const config = getNotionOAuthConfig()
    return {
      oauthConfigured: Boolean(config.clientId && config.clientSecret),
      redirectUri: config.redirectUri,
      authorizationUrl: config.authorizationUrl,
    }
  } catch {
    return { oauthConfigured: false, redirectUri: null, authorizationUrl: null }
  }
}

function defaultFrontendOrigin() {
  return (process.env.FRONTEND_URL || 'http://localhost:5174').trim().replace(/\/$/, '')
}

function resolveReturnTarget(req) {
  let returnOrigin = defaultFrontendOrigin()
  let returnPath = '/notion'

  if (req.headers.referer) {
    try {
      const refUrl = new URL(req.headers.referer)
      const isLocal = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(refUrl.origin)
      if (refUrl.origin === returnOrigin || isLocal) {
        returnOrigin = refUrl.origin
        if (refUrl.pathname && refUrl.pathname.startsWith('/') && !refUrl.pathname.startsWith('//')) {
          returnPath = refUrl.pathname
        }
      }
    } catch {}
  }

  const requestedPath = req.query.returnTo || req.body?.returnTo
  if (typeof requestedPath === 'string' && requestedPath.startsWith('/') && !requestedPath.startsWith('//')) {
    returnPath = requestedPath
  }

  return { returnOrigin, returnPath }
}

function notionReturnUrl(status, origin, returnPath = '/notion', reason = '') {
  const base = (origin || defaultFrontendOrigin()).replace(/\/$/, '')
  const safePath = returnPath && returnPath.startsWith('/') && !returnPath.startsWith('//') ? returnPath : '/notion'
  const url = new URL(safePath, base)
  url.searchParams.set('notion', status)
  if (reason) url.searchParams.set('notionError', reason)
  return url.toString()
}

function createNotionAuthSession(req) {
  const { clientId, redirectUri, authorizeUri, owner } = getNotionOAuthConfig()
  const state = randomBytes(32).toString('hex')
  const { returnOrigin, returnPath } = resolveReturnTarget(req)

  const now = Date.now()
  for (const [key, value] of pendingNotionAuth) {
    if (value.expiresAt <= now) pendingNotionAuth.delete(key)
  }

  pendingNotionAuth.set(state, {
    userId: String(req.user.id),
    returnOrigin,
    returnPath,
    redirectUri,
    expiresAt: now + 10 * 60 * 1000,
  })

  return buildNotionAuthorizationUrl({
    clientId,
    redirectUri,
    authorizeUri,
    state,
    owner: owner || 'user',
  })
}

function sendNotionError(res, err, fallbackMessage, capabilityHint = '') {
  if (err.code === 'NOTION_NOT_CONNECTED' || err.code === 'NOTION_REAUTH_REQUIRED') {
    return res.status(401).json({
      error: err.code,
      reauthRequired: true,
      message: err.message,
    })
  }
  if (err.status === 400) {
    return res.status(400).json({ error: 'ValidationError', message: err.message })
  }
  if (err.status === 403 || err.code === 'restricted_resource') {
    return res.status(403).json({
      error: 'NotionCapabilityOrAccessError',
      message: capabilityHint
        ? `${err.message} ${capabilityHint}`
        : err.message,
    })
  }
  if (err.status === 404 || err.code === 'object_not_found') {
    return res.status(404).json({ error: 'NotFound', message: err.message || 'Requested Notion item was not found.' })
  }
  if (err.status === 429 || err.code === 'rate_limited') {
    return res.status(429).json({
      error: 'RateLimited',
      message: 'Notion API rate limit reached (average 3 requests/sec). Please wait a moment and try again.',
    })
  }
  return res.status(502).json({
    error: 'NotionApiError',
    message: err.message || fallbackMessage,
  })
}

async function notionAgentRequest(path, { token, ...options } = {}) {
  const config = getAgentConfig()
  const response = await fetch(`https://api.notion.com/v1/${path}`, {
    ...options,
    headers: {
      Authorization: `Bearer ${token || config.token}`,
      'Notion-Version': notionVersion,
      'Content-Type': 'application/json',
      ...options.headers,
    },
  })
  const body = await response.json().catch(() => ({}))
  if (!response.ok) {
    const error = new Error(body.message || `Notion returned ${response.status}.`)
    error.status = response.status
    throw error
  }
  return body
}

// Exempt the OAuth callback from session auth because Notion redirects the browser here directly;
// user identity is bound on the server via the single-use `state` token.
router.use((req, res, next) => {
  if (req.method === 'GET' && (req.path === '/callback' || req.path === '/callback/')) return next()
  return requireAuth(req, res, next)
})

// ── Public OAuth 2.0 Flow ──

router.get('/connect', oauthLimiter, (req, res) => {
  try {
    const authorizationUrl = createNotionAuthSession(req)
    return res.redirect(authorizationUrl)
  } catch (err) {
    const { returnOrigin, returnPath } = resolveReturnTarget(req)
    return res.redirect(notionReturnUrl('error', returnOrigin, returnPath, 'notion_oauth_unavailable'))
  }
})

router.post('/connect', oauthLimiter, (req, res) => {
  try {
    const authorizationUrl = createNotionAuthSession(req)
    return res.json({ success: true, authorizationUrl })
  } catch (err) {
    return res.status(503).json({ error: 'NotionOAuthUnavailable', message: err.message })
  }
})

router.get('/callback', oauthLimiter, async (req, res) => {
  const state = String(req.query.state || '')
  const pending = state ? pendingNotionAuth.get(state) : null
  if (state) pendingNotionAuth.delete(state)

  if (!pending || pending.expiresAt <= Date.now()) {
    return res.redirect(notionReturnUrl('error', pending?.returnOrigin, pending?.returnPath, 'state_invalid_or_expired'))
  }

  if (req.query.error) {
    const providerError = String(req.query.error)
    const status = providerError === 'access_denied' ? 'cancelled' : 'error'
    return res.redirect(notionReturnUrl(status, pending.returnOrigin, pending.returnPath, providerError))
  }

  const code = typeof req.query.code === 'string' ? req.query.code.trim() : ''
  if (!code) {
    return res.redirect(notionReturnUrl('error', pending.returnOrigin, pending.returnPath, 'authorization_code_missing'))
  }

  try {
    const redirectUri = pending.redirectUri || getNotionOAuthConfig().redirectUri
    const tokens = await exchangeNotionCode({ code, redirectUri })
    db.saveNotionConnection(pending.userId, tokens)
    return res.redirect(notionReturnUrl('connected', pending.returnOrigin, pending.returnPath))
  } catch (err) {
    console.error('Notion OAuth callback failed:', err.message)
    return res.redirect(notionReturnUrl('error', pending.returnOrigin, pending.returnPath, err.oauthError || 'token_exchange_failed'))
  }
})

// Frontend redirect handler when Notion redirects back to the configured app URL (e.g. https://localhost:5174/)
router.post('/callback', oauthLimiter, async (req, res) => {
  const state = typeof req.body?.state === 'string' ? req.body.state.trim() : ''
  const pending = state ? pendingNotionAuth.get(state) : null
  if (state) pendingNotionAuth.delete(state)

  if (!pending || pending.expiresAt <= Date.now() || pending.userId !== String(req.user.id)) {
    return res.status(400).json({
      error: 'InvalidOAuthState',
      status: 'error',
      reason: 'state_invalid_or_expired',
      message: 'Notion authorization state is invalid or expired. Please try connecting again.',
    })
  }

  if (req.body?.error) {
    const providerError = String(req.body.error)
    const status = providerError === 'access_denied' ? 'cancelled' : 'error'
    return res.json({
      success: false,
      status,
      reason: providerError,
      returnPath: pending.returnPath,
    })
  }

  const code = typeof req.body?.code === 'string' ? req.body.code.trim() : ''
  if (!code) {
    return res.status(400).json({
      error: 'MissingAuthorizationCode',
      status: 'error',
      reason: 'authorization_code_missing',
      message: 'Authorization code is missing.',
    })
  }

  try {
    const redirectUri = pending.redirectUri || getNotionOAuthConfig().redirectUri
    const tokens = await exchangeNotionCode({ code, redirectUri })
    db.saveNotionConnection(pending.userId, tokens)
    return res.json({
      success: true,
      status: 'connected',
      returnPath: pending.returnPath,
      connection: db.getNotionConnection(pending.userId),
    })
  } catch (err) {
    console.error('Notion OAuth callback failed:', err.message)
    return res.status(502).json({
      error: 'NotionTokenExchangeFailed',
      status: 'error',
      reason: err.oauthError || 'token_exchange_failed',
      message: err.message || 'Could not complete Notion authorization.',
    })
  }
})

router.get('/connection', (req, res) => {
  const { oauthConfigured, authorizationUrl, redirectUri } = getOAuthAvailability()
  const connection = db.getNotionConnection(req.user.id)
  return res.json({ success: true, oauthConfigured, authorizationUrl, redirectUri, connection })
})

router.post('/disconnect', (req, res) => {
  db.disconnectNotion(req.user.id)
  return res.json({ success: true, connection: { connected: false }, message: 'Notion tokens removed.' })
})

async function handleConnectionTest(req, res) {
  try {
    const bot = await db.withNotionAccessToken(req.user.id, (accessToken) => fetchNotionSelf(accessToken))
    const connection = db.getNotionConnection(req.user.id)
    return res.json({
      success: true,
      connection,
      bot: {
        id: bot.id,
        name: bot.name || null,
        type: bot.type || 'bot',
        owner: bot.bot?.owner || null,
        workspaceName: bot.bot?.workspace_name || connection.workspaceName || null,
      },
    })
  } catch (err) {
    return sendNotionError(res, err, 'Notion test API call failed.')
  }
}

router.get('/test', handleConnectionTest)
router.post('/test', handleConnectionTest)

// ── AI Meeting Notes (uses @notionhq/client meetingNotes + paginated children) ──

router.get('/meeting-notes', async (req, res) => {
  try {
    const limit = req.query.limit ? Number(req.query.limit) : 50
    const before = typeof req.query.before === 'string' ? req.query.before.trim() : ''
    const data = await db.withNotionAccessToken(req.user.id, (accessToken) =>
      listMeetingNotes(accessToken, { limit, before }),
    )
    return res.json({ success: true, ...data })
  } catch (err) {
    return sendNotionError(
      res,
      err,
      'Could not load AI meeting notes from Notion.',
      'Ensure "Read content" is enabled in the Notion Developer Portal and the note page is shared with this OAuth connection.',
    )
  }
})

router.post('/meeting-notes/import', async (req, res) => {
  try {
    const uri = typeof req.body?.uri === 'string' ? req.body.uri.trim() : ''
    const meetingNote = await db.withNotionAccessToken(req.user.id, (accessToken) =>
      importMeetingNoteByUri(accessToken, uri),
    )
    return res.json({ success: true, meetingNote })
  } catch (err) {
    return sendNotionError(
      res,
      err,
      'Could not import meeting note from that Notion URI.',
      'Ensure "Read content" is enabled and the page is shared with this integration.',
    )
  }
})

router.get('/meeting-notes/:id', async (req, res) => {
  try {
    const details = await db.withNotionAccessToken(req.user.id, (accessToken) =>
      getMeetingNoteDetails(accessToken, req.params.id),
    )
    return res.json({ success: true, ...details })
  } catch (err) {
    return sendNotionError(
      res,
      err,
      'Could not retrieve meeting note transcript.',
      'Ensure "Read content" is enabled and the meeting note page is shared with this integration.',
    )
  }
})

// ── Comments (list paginated comments, add new comment, reply to discussion_id) ──

router.get('/comments', async (req, res) => {
  try {
    const blockId = typeof req.query.blockId === 'string' ? req.query.blockId.trim() : ''
    const startCursor = typeof req.query.cursor === 'string' ? req.query.cursor.trim() : null
    const pageSize = req.query.pageSize ? Number(req.query.pageSize) : 50
    const data = await db.withNotionAccessToken(req.user.id, (accessToken) =>
      listComments(accessToken, { blockId, startCursor, pageSize }),
    )
    return res.json({ success: true, ...data })
  } catch (err) {
    return sendNotionError(
      res,
      err,
      'Could not read comments from Notion.',
      'Enable "Read comments" in your Notion Developer Portal integration settings and re-authorize if needed.',
    )
  }
})

router.post('/comments', async (req, res) => {
  try {
    const {
      pageId,
      blockId,
      discussionId,
      body,
      displayNameType,
      customDisplayName,
    } = req.body || {}
    const comment = await db.withNotionAccessToken(req.user.id, (accessToken) =>
      createComment(accessToken, {
        pageId,
        blockId,
        discussionId,
        body,
        displayNameType,
        customDisplayName,
      }),
    )
    return res.status(201).json({ success: true, comment })
  } catch (err) {
    return sendNotionError(
      res,
      err,
      'Could not post comment to Notion.',
      'Enable "Insert comments" in your Notion Developer Portal integration settings.',
    )
  }
})

// ── Custom Agent Status & Chat ──

router.get('/status', (req, res) => {
  const { configured, agentId } = getAgentConfig()
  const { oauthConfigured, authorizationUrl, redirectUri } = getOAuthAvailability()
  const connection = db.getNotionConnection(req.user.id)
  return res.json({
    configured,
    agentId: configured ? agentId : null,
    oauthConfigured,
    authorizationUrl,
    redirectUri,
    connection,
  })
})

router.post('/chat', chatLimiter, async (req, res) => {
  const { token, agentId, configured } = getAgentConfig()
  if (!configured) return res.status(503).json({ error: 'NotionNotConfigured', message: 'Notion Custom Agent access is not configured on the server.' })

  const message = typeof req.body?.message === 'string' ? req.body.message.trim() : ''
  const threadId = typeof req.body?.threadId === 'string' ? req.body.threadId : ''
  if (!message || message.length > 4000) return res.status(400).json({ error: 'ValidationError', message: 'Enter a message of 1 to 4,000 characters.' })
  if (threadId && notionThreads.get(threadId) !== String(req.user.id)) return res.status(404).json({ error: 'NotFound', message: 'That Notion conversation was not found.' })

  try {
    const result = threadId
      ? await notionAgentRequest(`threads/${encodeURIComponent(threadId)}/messages`, { token, method: 'POST', body: JSON.stringify({ message }) })
      : await notionAgentRequest(`agents/${encodeURIComponent(agentId)}/chat`, { token, method: 'POST', body: JSON.stringify({ message }) })
    const returnedThreadId = result.thread_id || threadId
    if (returnedThreadId) notionThreads.set(returnedThreadId, String(req.user.id))
    return res.status(202).json({ threadId: returnedThreadId, status: result.status || 'pending' })
  } catch (error) {
    console.error('Notion chat request failed:', error.message)
    return res.status(502).json({ error: 'NotionRequestFailed', message: 'Notion could not start this conversation. Check the server integration and agent permissions.' })
  }
})

router.get('/chat/:threadId', async (req, res) => {
  const { token, agentId, configured } = getAgentConfig()
  if (!configured) return res.status(503).json({ error: 'NotionNotConfigured', message: 'Notion Custom Agent access is not configured on the server.' })
  const { threadId } = req.params
  if (notionThreads.get(threadId) !== String(req.user.id)) return res.status(404).json({ error: 'NotFound', message: 'That Notion conversation was not found.' })

  try {
    const [threadResult, messagesResult] = await Promise.all([
      notionAgentRequest(`agents/${encodeURIComponent(agentId)}/threads?id=${encodeURIComponent(threadId)}`, { token }),
      notionAgentRequest(`threads/${encodeURIComponent(threadId)}/messages?page_size=100`, { token }),
    ])
    return res.json({
      status: threadResult.results?.[0]?.status || 'pending',
      messages: (messagesResult.results || []).map(item => ({
        id: item.id,
        role: item.role,
        content: item.content || '',
      })),
    })
  } catch (error) {
    console.error('Notion conversation could not be read:', error.message)
    return res.status(502).json({ error: 'NotionRequestFailed', message: 'Could not retrieve the Notion response.' })
  }
})

export default router
