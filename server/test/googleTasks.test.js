import { test, describe, beforeEach, afterEach } from 'node:test'
import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'
import express from 'express'
import studyRoutes from '../src/routes/studyRoutes.js'
import { db } from '../src/db.js'
import { generateToken } from '../src/auth.js'
import { refreshGoogleAccessToken } from '../src/googleOAuth.js'

const USER_ID = 'google-tasks-user-1'

async function withServer(app, fn) {
  const server = await new Promise((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s))
  })
  const { port } = server.address()
  try {
    return await fn(`http://127.0.0.1:${port}`)
  } finally {
    await new Promise((resolve) => server.close(resolve))
  }
}

function buildApp() {
  const app = express()
  app.use(express.json())
  app.use('/api/study', studyRoutes)
  return app
}

describe('Google Tasks integration routes', () => {
  const origEnv = { ...process.env }
  const origFetch = globalThis.fetch

  beforeEach(() => {
    process.env.JWT_SECRET = 'test-only-random-secret-that-is-long-enough'
    process.env.GOOGLE_CLIENT_ID = 'test-client-id'
    process.env.GOOGLE_CLIENT_SECRET = 'test-client-secret'
    process.env.GOOGLE_TOKEN_ENCRYPTION_KEY = randomBytes(32).toString('base64url')
    process.env.FRONTEND_URL = 'http://localhost:5174'
    db.disconnectGoogleTasks(USER_ID)
  })

  afterEach(() => {
    process.env = { ...origEnv }
    globalThis.fetch = origFetch
    db.disconnectGoogleTasks(USER_ID)
  })

  test('access-token returns 404 GOOGLE_TASKS_NOT_CONNECTED when not connected', async () => {
    const token = generateToken({ id: USER_ID })
    await withServer(buildApp(), async (baseUrl) => {
      const res = await fetch(`${baseUrl}/api/study/integrations/google/access-token`, {
        headers: { Authorization: `Bearer ${token}` },
      })
      const data = await res.json()
      assert.equal(res.status, 404)
      assert.equal(data.code, 'GOOGLE_TASKS_NOT_CONNECTED')
    })
  })

  test('connect returns a tasks.readonly authorization URL and callback rejects bad state', async () => {
    const token = generateToken({ id: USER_ID })
    await withServer(buildApp(), async (baseUrl) => {
      const connectRes = await fetch(`${baseUrl}/api/study/integrations/google/connect`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      })
      const connectData = await connectRes.json()
      assert.equal(connectRes.status, 200)
      const url = new URL(connectData.authorizationUrl)
      assert.match(url.searchParams.get('scope') || '', /tasks\.readonly/)
      assert.match(url.searchParams.get('redirect_uri') || '', /integrations\/google\/callback/)
      assert.ok(url.searchParams.get('state'))

      const callbackRes = await fetch(`${baseUrl}/api/study/integrations/google/callback?state=bad&code=x`, {
        redirect: 'manual',
      })
      assert.equal(callbackRes.status, 302)
      assert.match(callbackRes.headers.get('location') || '', /googleTasks=error/)
    })
  })

  test('access-token returns stored token and refreshes expired tokens server-side', async () => {
    const token = generateToken({ id: USER_ID })
    db.saveGoogleTasksConnection(USER_ID, {
      accessToken: 'stored-access',
      refreshToken: 'stored-refresh',
      expiry: Date.now() + 3600_000,
    })
    await withServer(buildApp(), async (baseUrl) => {
      const fresh = await fetch(`${baseUrl}/api/study/integrations/google/access-token`, {
        headers: { Authorization: `Bearer ${token}` },
      })
      const freshData = await fresh.json()
      assert.equal(fresh.status, 200)
      assert.equal(freshData.accessToken, 'stored-access')
      assert.ok(freshData.expiresAt)
    })

    db.saveGoogleTasksConnection(USER_ID, {
      accessToken: 'expired-access',
      refreshToken: 'stored-refresh',
      expiry: Date.now() - 1000,
    })
    let refreshBody = null
    const realFetch = origFetch
    globalThis.fetch = async (url, options = {}) => {
      if (!String(url).includes('oauth2.googleapis.com/token')) {
        return realFetch(url, options)
      }
      refreshBody = String(options.body || '')
      return {
        ok: true,
        status: 200,
        json: async () => ({ access_token: 'refreshed-access', expires_in: 3600 }),
      }
    }
    await withServer(buildApp(), async (baseUrl) => {
      const res = await fetch(`${baseUrl}/api/study/integrations/google/access-token`, {
        headers: { Authorization: `Bearer ${token}` },
      })
      const data = await res.json()
      assert.equal(res.status, 200)
      assert.equal(data.accessToken, 'refreshed-access')
    })
    const params = new URLSearchParams(refreshBody)
    assert.equal(params.get('grant_type'), 'refresh_token')
    assert.equal(params.get('refresh_token'), 'stored-refresh')
    assert.equal(params.get('client_secret'), 'test-client-secret')
  })

  test('disconnect removes the stored connection', async () => {
    const token = generateToken({ id: USER_ID })
    db.saveGoogleTasksConnection(USER_ID, {
      accessToken: 'stored-access',
      refreshToken: 'stored-refresh',
      expiry: Date.now() + 3600_000,
    })
    await withServer(buildApp(), async (baseUrl) => {
      const res = await fetch(`${baseUrl}/api/study/integrations/google/disconnect`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      })
      assert.equal(res.status, 200)
      assert.equal(db.getGoogleTasksConnection(USER_ID).connected, false)
    })
  })

  test('refreshGoogleAccessToken posts the refresh token to the token endpoint', async () => {
    let seenUrl = null
    let seenBody = null
    globalThis.fetch = async (url, options = {}) => {
      seenUrl = String(url)
      seenBody = String(options.body || '')
      return { ok: true, status: 200, json: async () => ({ access_token: 'new-access', expires_in: 3600 }) }
    }
    const tokens = await refreshGoogleAccessToken('my-refresh-token')
    assert.equal(tokens.access_token, 'new-access')
    assert.match(seenUrl, /oauth2\.googleapis\.com\/token/)
    const params = new URLSearchParams(seenBody)
    assert.equal(params.get('grant_type'), 'refresh_token')
    assert.equal(params.get('refresh_token'), 'my-refresh-token')
  })
})
