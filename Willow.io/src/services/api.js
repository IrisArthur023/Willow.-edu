import { backendContracts } from './contracts'

const AUTH_CONFIG = (import.meta.env.VITE_AUTH_API_URL || 'https://willow-edu-4.onrender.com/api').replace(/\/+$/, '')
const AUTH_BASE = AUTH_CONFIG.endsWith('/auth') ? AUTH_CONFIG : `${AUTH_CONFIG}/auth`
const API_ROOT = AUTH_CONFIG.endsWith('/auth') ? AUTH_CONFIG.slice(0, -'/auth'.length) : AUTH_CONFIG
let sessionToken = null
let sessionUserId = null
const OFFLINE_QUEUE_KEY = 'grove_offline_writes'

export class ApiError extends Error {
  constructor(message, { status = 0, code = 'REQUEST_FAILED', details } = {}) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.code = code
    this.details = details
  }
}

export function setSessionToken(token, userId = null) {
  sessionToken = typeof token === 'string' && token ? token : null
  sessionUserId = userId || null
}

export function getSessionToken() {
  return sessionToken
}

export function getSessionUserId() {
  return sessionUserId
}

function queueOfflineWrite(url, options) {
  if (String(url).includes('/auth/')) return false
  const userId = sessionUserId
  if (userId && sessionUserId && userId !== sessionUserId) return false
  try {
    const queue = JSON.parse(localStorage.getItem(OFFLINE_QUEUE_KEY) || '[]')
    queue.push({
      url: String(url), method: options.method, body: options.body ?? null,
      contentType: options.headers?.get?.('Content-Type') || options.headers?.['Content-Type'] || 'application/json',
      idempotencyKey: options.headers?.get?.('Idempotency-Key') || options.headers?.['Idempotency-Key'],
      userId, queuedAt: new Date().toISOString(),
    })
    localStorage.setItem(OFFLINE_QUEUE_KEY, JSON.stringify(queue))
    return true
  } catch { return false }
}

export async function flushOfflineWrites() {
  if (typeof navigator !== 'undefined' && !navigator.onLine) return
  let queue
  try { queue = JSON.parse(localStorage.getItem(OFFLINE_QUEUE_KEY) || '[]') } catch { return }
  const remaining = []
  for (const item of queue) {
    if (item.userId && sessionUserId && item.userId !== sessionUserId) { remaining.push(item); continue }
    try {
      const headers = { 'Content-Type': item.contentType, ...(item.idempotencyKey ? { 'Idempotency-Key': item.idempotencyKey } : {}), ...authHeaders(item.userId) }
      const response = await globalThis.fetch(item.url, {
        method: item.method, body: item.body, headers, credentials: 'include',
      })
      if (!response.ok) remaining.push(item)
    } catch { remaining.push(item) }
  }
  try { localStorage.setItem(OFFLINE_QUEUE_KEY, JSON.stringify(remaining)) } catch { /* ignore storage errors */ }
}

if (typeof window !== 'undefined') window.addEventListener('online', flushOfflineWrites)

export function authHeaders() {
  return {
    ...(sessionToken ? { Authorization: `Bearer ${sessionToken}` } : {}),
  }
}

export async function apiFetch(url, options = {}) {
  const method = (options.method || 'GET').toUpperCase()
  const requestHeaders = new Headers(options.headers || {})
  if (method !== 'GET' && !requestHeaders.has('Idempotency-Key') && globalThis.crypto?.randomUUID) requestHeaders.set('Idempotency-Key', globalThis.crypto.randomUUID())
  const { timeoutMs, ...fetchOptions } = options
  const requestOptions = { ...fetchOptions, method, headers: requestHeaders }
  if (method !== 'GET' && typeof navigator !== 'undefined' && !navigator.onLine) {
    if (queueOfflineWrite(url, requestOptions)) {
      throw new ApiError('Network unavailable. This change is saved and will sync when you are back online.', { code: 'OFFLINE_QUEUED' })
    }
  }
  const attempts = method === 'GET' ? 2 : 1
  let lastError
  for (let attempt = 0; attempt < attempts; attempt += 1) {
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), timeoutMs || 12000)
    try {
      const headers = new Headers(requestHeaders)
      for (const [key, value] of Object.entries(authHeaders())) headers.set(key, value)
      const response = await globalThis.fetch(url, {
        ...fetchOptions,
        headers,
        credentials: 'include',
        signal: fetchOptions.signal || controller.signal,
      })
      clearTimeout(timer)
      return response
    } catch (cause) {
      clearTimeout(timer)
      lastError = new ApiError(cause?.name === 'AbortError' ? 'The request timed out. Please try again.' : 'Could not reach the service. Check your connection and try again.', {
        code: cause?.name === 'AbortError' ? 'TIMEOUT' : 'NETWORK_ERROR',
        details: cause,
      })
      if (attempt + 1 < attempts) continue
      if (method !== 'GET' && queueOfflineWrite(url, requestOptions)) {
        lastError = new ApiError('Network unavailable. This change is saved and will sync when you are back online.', { code: 'OFFLINE_QUEUED' })
      }
    }
  }
  throw lastError
}

export async function requestJson(url, options = {}) {
  const response = await apiFetch(url, options)
  const payload = await response.json().catch(() => ({}))
  if (!response.ok) {
    const detail = Array.isArray(payload.detail)
      ? payload.detail.map(item => item.msg || item.message || String(item)).join(' ')
      : payload.detail
    throw new ApiError(payload.message || payload.error || detail || `Request failed (${response.status}).`, {
      status: response.status,
      code: payload.code || 'HTTP_ERROR',
      details: payload,
    })
  }
  return payload
}

async function authRequest(path, body) {
  const result = await requestJson(`${AUTH_BASE}${path}`, {
    method: body === undefined ? 'GET' : 'POST',
    headers: { ...(body === undefined ? {} : { 'Content-Type': 'application/json' }) },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  })
  if (!['/me', '/logout'].includes(path) && (!result?.user || typeof result.user !== 'object')) {
    throw new ApiError('The account service responded without the expected user profile. Please try again or contact support.', {
      code: 'INVALID_AUTH_RESPONSE',
    })
  }
  if (result.token || result.user?.id || result.user?.uid) setSessionToken(result.token, result.user?.uid || result.user?.id)
  if (path !== '/auth/logout') queueMicrotask(() => flushOfflineWrites())
  return result
}

export const authApi = {
  signIn: (email, password) => authRequest('/login', { email, password }),
  signUp: (email, password, username, accountPurpose) => authRequest('/signup', { email, password, username, accountPurpose }),
  signInGoogle: (credential) => authRequest('/google', { credential }),
  continueAsGuest: () => authRequest('/guest', {}),
  session: () => authRequest('/me'),
  signOut: () => authRequest('/logout', {}),
}

export const telegramApi = {
  status: () => requestJson(`${API_ROOT}/telegram/status`),
  createPairingCode: () => requestJson(`${API_ROOT}/telegram/pairing`, { method: 'POST' }),
  sendTest: () => requestJson(`${API_ROOT}/telegram/test`, { method: 'POST' }),
}

export const notionApi = {
  status: () => requestJson(`${API_ROOT}/notion/status`),
  connection: () => requestJson(`${API_ROOT}/notion/connection`),
  connect: (returnTo = '/notion') => requestJson(`${API_ROOT}/notion/connect`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ returnTo }),
  }),
  completeCallback: ({ code, state, error }) => requestJson(`${API_ROOT}/notion/callback`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ code, state, error }),
  }),
  disconnect: () => requestJson(`${API_ROOT}/notion/disconnect`, { method: 'POST' }),
  testConnection: () => requestJson(`${API_ROOT}/notion/test`),
  listMeetingNotes: ({ limit = 50, before = '' } = {}) => {
    const params = new URLSearchParams()
    if (limit) params.set('limit', String(limit))
    if (before) params.set('before', before)
    return requestJson(`${API_ROOT}/notion/meeting-notes?${params.toString()}`)
  },
  importMeetingNote: uri => requestJson(`${API_ROOT}/notion/meeting-notes/import`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ uri }),
  }),
  getMeetingNote: id => requestJson(`${API_ROOT}/notion/meeting-notes/${encodeURIComponent(id)}`),
  listComments: ({ blockId, cursor = '', pageSize = 50 }) => {
    const params = new URLSearchParams({ blockId, pageSize: String(pageSize) })
    if (cursor) params.set('cursor', cursor)
    return requestJson(`${API_ROOT}/notion/comments?${params.toString()}`)
  },
  createComment: payload => requestJson(`${API_ROOT}/notion/comments`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  }),
}

export { backendContracts }
