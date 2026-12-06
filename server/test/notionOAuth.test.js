import { test, describe, beforeEach, afterEach } from 'node:test'
import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'
import express from 'express'
import {
  DEFAULT_NOTION_API_VERSION,
  buildNotionAuthorizationUrl,
  exchangeNotionCode,
  getNotionOAuthConfig,
  refreshNotionToken,
} from '../src/notionOAuth.js'
import { db } from '../src/db.js'
import { generateToken } from '../src/auth.js'
import notionRoutes from '../src/routes/notionRoutes.js'
import {
  createComment,
  extractNotionIdFromUri,
  getMeetingNoteDetails,
  importMeetingNoteByUri,
  listComments,
  listMeetingNotes,
} from '../src/notionService.js'

async function withServer(app, fn) {
  const server = await new Promise((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s))
  })
  const { port } = server.address()
  const baseUrl = `http://127.0.0.1:${port}`
  try {
    return await fn(baseUrl)
  } finally {
    await new Promise((resolve) => server.close(resolve))
  }
}

describe('Notion OAuth 2.0 Configuration & Helpers', () => {
  const origEnv = { ...process.env }
  const origFetch = globalThis.fetch

  beforeEach(() => {
    delete process.env.NOTION_CLIENT_ID
    delete process.env.NOTION_CLIENT_SECRET
    delete process.env.NOTION_AUTHORIZATION_URL
    delete process.env.NOTION_REDIRECT_URI
    delete process.env.NOTION_API_VERSION
    delete process.env.NODE_ENV
  })

  afterEach(() => {
    process.env = { ...origEnv }
    globalThis.fetch = origFetch
  })

  test('throws clear error when NOTION_CLIENT_ID or NOTION_CLIENT_SECRET is missing', () => {
    assert.throws(() => getNotionOAuthConfig(), /Notion OAuth credentials are missing/)
    process.env.NOTION_CLIENT_ID = 'client-123'
    assert.throws(() => getNotionOAuthConfig(), /Notion OAuth credentials are missing/)
  })

  test('uses local Express callback URI in dev and requires explicit URI in production', () => {
    process.env.NOTION_CLIENT_ID = 'client-123'
    process.env.NOTION_CLIENT_SECRET = 'secret-456'

    const devConfig = getNotionOAuthConfig()
    assert.equal(devConfig.redirectUri, 'http://localhost:5000/api/notion/callback')
    assert.equal(devConfig.notionVersion, DEFAULT_NOTION_API_VERSION)

    process.env.NODE_ENV = 'production'
    assert.throws(() => getNotionOAuthConfig(), /NOTION_REDIRECT_URI is required in production/)

    process.env.NOTION_REDIRECT_URI = 'https://api.example.com/api/notion/callback'
    const prodConfig = getNotionOAuthConfig()
    assert.equal(prodConfig.redirectUri, 'https://api.example.com/api/notion/callback')
  })

  test('buildNotionAuthorizationUrl constructs valid Notion authorize URL with state', () => {
    const urlStr = buildNotionAuthorizationUrl({
      clientId: '42cd872b-594c-810e-a489-0037f0f49618',
      redirectUri: 'http://localhost:5000/api/notion/callback',
      state: 'state-xyz',
    })

    const parsed = new URL(urlStr)
    assert.equal(parsed.origin, 'https://api.notion.com')
    assert.equal(parsed.pathname, '/v1/oauth/authorize')
    assert.equal(parsed.searchParams.get('client_id'), '42cd872b-594c-810e-a489-0037f0f49618')
    assert.equal(parsed.searchParams.get('response_type'), 'code')
    assert.equal(parsed.searchParams.get('owner'), 'user')
    assert.equal(parsed.searchParams.get('redirect_uri'), 'http://localhost:5000/api/notion/callback')
    assert.equal(parsed.searchParams.get('state'), 'state-xyz')
  })

  test('parses NOTION_AUTHORIZATION_URL for client_id, redirect_uri, and base URL', () => {
    process.env.NOTION_CLIENT_SECRET = 'secret-456'
    process.env.NOTION_AUTHORIZATION_URL =
      'https://api.notion.com/v1/oauth/authorize?client_id=42cd872b-594c-810e-a489-0037f0f49618&response_type=code&owner=user&redirect_uri=https%3A%2F%2Flocalhost%3A5174%2F'

    const config = getNotionOAuthConfig()
    assert.equal(config.clientId, '42cd872b-594c-810e-a489-0037f0f49618')
    assert.equal(config.redirectUri, 'https://localhost:5174/')
    assert.equal(
      config.authorizationUrl,
      'https://api.notion.com/v1/oauth/authorize?client_id=42cd872b-594c-810e-a489-0037f0f49618&response_type=code&owner=user&redirect_uri=https%3A%2F%2Flocalhost%3A5174%2F',
    )
  })

  test('exchangeNotionCode and refreshNotionToken send Basic auth and Notion-Version', async () => {
    process.env.NOTION_CLIENT_ID = 'cid'
    process.env.NOTION_CLIENT_SECRET = 'csecret'

    const calls = []
    globalThis.fetch = async (url, options) => {
      calls.push({ url, options })
      return new Response(JSON.stringify({
        access_token: 'ntn_access_1',
        refresh_token: 'ntn_refresh_1',
        workspace_id: 'ws_1',
        workspace_name: 'Study Space',
        bot_id: 'bot_1',
      }), { status: 200, headers: { 'Content-Type': 'application/json' } })
    }

    const exchanged = await exchangeNotionCode({
      code: 'auth_code_abc',
      redirectUri: 'http://localhost:5000/api/notion/callback',
    })
    assert.equal(exchanged.access_token, 'ntn_access_1')
    assert.equal(calls[0].url, 'https://api.notion.com/v1/oauth/token')
    assert.equal(calls[0].options.headers.Authorization, `Basic ${Buffer.from('cid:csecret').toString('base64')}`)
    assert.equal(calls[0].options.headers['Notion-Version'], DEFAULT_NOTION_API_VERSION)
    assert.deepEqual(JSON.parse(calls[0].options.body), {
      grant_type: 'authorization_code',
      code: 'auth_code_abc',
      redirect_uri: 'http://localhost:5000/api/notion/callback',
    })

    const refreshed = await refreshNotionToken('ntn_refresh_1')
    assert.equal(refreshed.refresh_token, 'ntn_refresh_1')
    assert.deepEqual(JSON.parse(calls[1].options.body), {
      grant_type: 'refresh_token',
      refresh_token: 'ntn_refresh_1',
    })
  })
})

describe('Notion OAuth Routes, Encrypted Storage & Token Rotation', () => {
  const origEnv = { ...process.env }
  const origFetch = globalThis.fetch
  const testUserId = `notion_test_${Date.now()}`

  beforeEach(() => {
    process.env.JWT_SECRET = 'test-only-random-secret-that-is-at-least-32-chars'
    process.env.NOTION_TOKEN_ENCRYPTION_KEY = randomBytes(32).toString('base64url')
    process.env.NOTION_CLIENT_ID = 'test-notion-client'
    process.env.NOTION_CLIENT_SECRET = 'test-notion-secret'
    process.env.NOTION_REDIRECT_URI = 'http://localhost:5000/api/notion/callback'
    process.env.FRONTEND_URL = 'http://localhost:5174'
  })

  afterEach(() => {
    db.disconnectNotion(testUserId)
    process.env = { ...origEnv }
    globalThis.fetch = origFetch
  })

  test('handles state verification, cancellation, approval, encrypted persistence, refresh rotation, and test API call', async () => {
    const app = express()
    app.use(express.json())
    app.use('/api/notion', notionRoutes)

    const jwt = generateToken({ id: testUserId, email: 'test@example.com' })

    const realFetch = origFetch
    globalThis.fetch = async (url, options) => {
      if (String(url).startsWith('http://127.0.0.1:')) {
        return realFetch(url, options)
      }
      if (url === 'https://api.notion.com/v1/oauth/token') {
        const body = JSON.parse(options.body)
        if (body.grant_type === 'authorization_code') {
          return new Response(JSON.stringify({
            access_token: 'ntn_initial_access',
            refresh_token: 'ntn_initial_refresh',
            expires_in: 3600,
            workspace_id: 'ws_test',
            workspace_name: 'Willow Test WS',
            bot_id: 'bot_test',
            owner: { type: 'user', user: { name: 'Tester', person: { email: 'test@example.com' } } },
          }), { status: 200, headers: { 'Content-Type': 'application/json' } })
        }
        if (body.grant_type === 'refresh_token') {
          assert.equal(body.refresh_token, 'ntn_initial_refresh')
          return new Response(JSON.stringify({
            access_token: 'ntn_rotated_access',
            refresh_token: 'ntn_rotated_refresh',
            expires_in: 3600,
            workspace_id: 'ws_test',
            workspace_name: 'Willow Test WS',
            bot_id: 'bot_test',
          }), { status: 200, headers: { 'Content-Type': 'application/json' } })
        }
      }
      if (url === 'https://api.notion.com/v1/users/me') {
        if (options.headers.Authorization === 'Bearer ntn_initial_access') {
          return new Response(JSON.stringify({ code: 'unauthorized', message: 'Token expired' }), {
            status: 401,
            headers: { 'Content-Type': 'application/json' },
          })
        }
        assert.equal(options.headers.Authorization, 'Bearer ntn_rotated_access')
        return new Response(JSON.stringify({
          id: 'bot_test',
          type: 'bot',
          name: 'Willow Notion Sync',
          bot: { workspace_name: 'Willow Test WS' },
        }), { status: 200, headers: { 'Content-Type': 'application/json' } })
      }
      throw new Error(`Unexpected fetch URL in test: ${url}`)
    }

    await withServer(app, async (baseUrl) => {
      // 1. Initiate OAuth for cancellation check
      const connectCancelRes = await realFetch(`${baseUrl}/api/notion/connect`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${jwt}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ returnTo: '/notion' }),
      })
      assert.equal(connectCancelRes.status, 200)
      const { authorizationUrl: cancelAuthUrl } = await connectCancelRes.json()
      const cancelState = new URL(cancelAuthUrl).searchParams.get('state')
      assert.ok(cancelState && cancelState.length >= 32)

      // Simulate user clicking Cancel -> Notion redirects with error=access_denied
      const cancelCbRes = await realFetch(
        `${baseUrl}/api/notion/callback?error=access_denied&state=${encodeURIComponent(cancelState)}`,
        { redirect: 'manual' },
      )
      assert.equal(cancelCbRes.status, 302)
      assert.equal(
        cancelCbRes.headers.get('location'),
        'http://localhost:5174/notion?notion=cancelled&notionError=access_denied',
      )

      // Replaying same state must fail
      const replayRes = await realFetch(
        `${baseUrl}/api/notion/callback?code=fake&state=${encodeURIComponent(cancelState)}`,
        { redirect: 'manual' },
      )
      assert.equal(replayRes.status, 302)
      assert.match(replayRes.headers.get('location'), /notionError=state_invalid_or_expired/)

      // 2. Initiate OAuth for approval check
      const connectRes = await realFetch(`${baseUrl}/api/notion/connect`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${jwt}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ returnTo: '/notion' }),
      })
      const { authorizationUrl } = await connectRes.json()
      const validState = new URL(authorizationUrl).searchParams.get('state')

      const okCbRes = await realFetch(
        `${baseUrl}/api/notion/callback?code=code_123&state=${encodeURIComponent(validState)}`,
        { redirect: 'manual' },
      )
      assert.equal(okCbRes.status, 302)
      assert.equal(okCbRes.headers.get('location'), 'http://localhost:5174/notion?notion=connected')

      // Connection metadata omits secrets
      const connRes = await realFetch(`${baseUrl}/api/notion/connection`, {
        headers: { Authorization: `Bearer ${jwt}` },
      })
      const connJson = await connRes.json()
      assert.equal(connJson.connection.connected, true)
      assert.equal(connJson.connection.workspaceName, 'Willow Test WS')
      assert.equal(connJson.connection.accessToken, undefined)
      assert.equal(connJson.connection.refreshToken, undefined)

      // 3. Test API call hits 401 -> rotates refresh token -> retries with rotated access token -> succeeds
      const testRes = await realFetch(`${baseUrl}/api/notion/test`, {
        headers: { Authorization: `Bearer ${jwt}` },
      })
      assert.equal(testRes.status, 200)
      const testJson = await testRes.json()
      assert.equal(testJson.success, true)
      assert.equal(testJson.bot.id, 'bot_test')
      assert.equal(testJson.bot.workspaceName, 'Willow Test WS')

      // 4. Disconnect removes stored tokens
      const discRes = await realFetch(`${baseUrl}/api/notion/disconnect`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${jwt}` },
      })
      assert.equal(discRes.status, 200)
      assert.equal(db.getNotionConnection(testUserId).connected, false)

      // 5. Frontend redirect URI flow via POST /api/notion/callback
      process.env.NOTION_AUTHORIZATION_URL =
        'https://api.notion.com/v1/oauth/authorize?client_id=42cd872b-594c-810e-a489-0037f0f49618&response_type=code&owner=user&redirect_uri=https%3A%2F%2Flocalhost%3A5174%2F'
      process.env.NOTION_REDIRECT_URI = 'https://localhost:5174/'
      const spaConnectRes = await realFetch(`${baseUrl}/api/notion/connect`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${jwt}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ returnTo: '/notion' }),
      })
      const spaConnectJson = await spaConnectRes.json()
      const spaUrl = new URL(spaConnectJson.authorizationUrl)
      assert.equal(spaUrl.searchParams.get('redirect_uri'), 'https://localhost:5174/')
      const spaState = spaUrl.searchParams.get('state')

      const postCbRes = await realFetch(`${baseUrl}/api/notion/callback`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${jwt}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: 'spa_code_456', state: spaState }),
      })
      assert.equal(postCbRes.status, 200)
      const postCbJson = await postCbRes.json()
      assert.equal(postCbJson.success, true)
      assert.equal(postCbJson.status, 'connected')
      assert.equal(postCbJson.returnPath, '/notion')
      assert.equal(postCbJson.connection.connected, true)
    })
  })
})

describe('Notion AI Meeting Notes, Transcript & Comments API', () => {
  const origEnv = { ...process.env }
  const origFetch = globalThis.fetch
  const testUserId = `notion_mn_test_${Date.now()}`

  beforeEach(() => {
    process.env.JWT_SECRET = 'test-only-random-secret-that-is-at-least-32-chars'
    process.env.NOTION_TOKEN_ENCRYPTION_KEY = randomBytes(32).toString('base64url')
    process.env.NOTION_CLIENT_ID = 'test-notion-client'
    process.env.NOTION_CLIENT_SECRET = 'test-notion-secret'
    process.env.NOTION_REDIRECT_URI = 'http://localhost:5000/api/notion/callback'
  })

  afterEach(() => {
    db.disconnectNotion(testUserId)
    process.env = { ...origEnv }
    globalThis.fetch = origFetch
  })

  test('extractNotionIdFromUri normalizes Notion URLs and raw 32-char IDs', () => {
    assert.equal(
      extractNotionIdFromUri('https://www.notion.so/myworkspace/Weekly-Sync-11112222333344445555666677778888?pvs=4'),
      '11112222-3333-4444-5555-666677778888',
    )
    assert.equal(
      extractNotionIdFromUri('11112222-3333-4444-5555-666677778888'),
      '11112222-3333-4444-5555-666677778888',
    )
    assert.equal(extractNotionIdFromUri('not-a-notion-id'), null)
  })

  test('lists meeting notes, imports by URI, loads paginated transcript & handles comments + attribution', async () => {
    db.saveNotionConnection(testUserId, {
      access_token: 'ntn_mn_token',
      refresh_token: 'ntn_mn_refresh',
      workspace_id: 'ws_mn',
      workspace_name: 'Meeting Notes WS',
      bot_id: 'bot_mn',
    })

    const noteId = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'
    const pageId = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb'
    const transcriptId = 'cccccccc-cccc-cccc-cccc-cccccccccccc'
    const summaryId = 'dddddddd-dddd-dddd-dddd-dddddddddddd'
    const notesId = 'eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee'
    const discussionId = 'ffffffff-ffff-ffff-ffff-ffffffffffff'

    const sampleBlock = {
      object: 'block',
      id: noteId,
      type: 'meeting_notes',
      parent: { type: 'page_id', page_id: pageId },
      created_time: '2026-12-01T10:00:00.000Z',
      last_edited_time: '2026-12-01T11:00:00.000Z',
      has_children: true,
      in_trash: false,
      meeting_notes: {
        is_full_page: true,
        title: [{ plain_text: 'Biology Study Group' }],
        status: 'notes_ready',
        children: {
          summary_block_id: summaryId,
          notes_block_id: notesId,
          transcript_block_id: transcriptId,
        },
        calendar_event: {
          start_time: '2026-12-01T10:00:00.000Z',
          end_time: '2026-12-01T10:45:00.000Z',
          attendees: ['user_1', 'user_2'],
        },
      },
    }

    const realFetch = origFetch
    globalThis.fetch = async (url, options = {}) => {
      if (String(url).startsWith('http://127.0.0.1:')) {
        return realFetch(url, options)
      }
      const parsed = new URL(String(url))
      assert.equal(options.headers['Notion-Version'], '2026-03-11')

      if (parsed.pathname === '/v1/blocks/meeting_notes/query') {
        return new Response(JSON.stringify({ results: [sampleBlock], has_more: false }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        })
      }
      if (parsed.pathname === `/v1/blocks/${pageId}`) {
        return new Response(JSON.stringify({ code: 'object_not_found', message: 'Not a block' }), {
          status: 404,
          headers: { 'Content-Type': 'application/json' },
        })
      }
      if (parsed.pathname === `/v1/pages/${pageId}`) {
        return new Response(JSON.stringify({
          object: 'page',
          id: pageId,
          url: `https://www.notion.so/${pageId.replace(/-/g, '')}`,
          properties: { title: { type: 'title', title: [{ plain_text: 'Biology Study Group' }] } },
        }), { status: 200, headers: { 'Content-Type': 'application/json' } })
      }
      if (parsed.pathname === `/v1/blocks/${pageId}/children`) {
        return new Response(JSON.stringify({ object: 'list', results: [sampleBlock], has_more: false, next_cursor: null }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        })
      }
      if (parsed.pathname === `/v1/blocks/${noteId}`) {
        return new Response(JSON.stringify(sampleBlock), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        })
      }
      if (parsed.pathname === `/v1/blocks/${transcriptId}/children`) {
        const cursor = parsed.searchParams.get('start_cursor')
        if (!cursor) {
          return new Response(JSON.stringify({
            object: 'list',
            has_more: true,
            next_cursor: 'cur_2',
            results: [{
              object: 'block',
              id: 'line_1',
              type: 'paragraph',
              has_children: false,
              in_trash: false,
              paragraph: { rich_text: [{ plain_text: '00:01 Alice: Let us review mitosis.' }] },
            }],
          }), { status: 200, headers: { 'Content-Type': 'application/json' } })
        }
        return new Response(JSON.stringify({
          object: 'list',
          has_more: false,
          next_cursor: null,
          results: [{
            object: 'block',
            id: 'line_2',
            type: 'paragraph',
            has_children: false,
            in_trash: false,
            paragraph: { rich_text: [{ plain_text: '00:15 Bob: Sounds good!' }] },
          }],
        }), { status: 200, headers: { 'Content-Type': 'application/json' } })
      }
      if (parsed.pathname === `/v1/blocks/${summaryId}/children` || parsed.pathname === `/v1/blocks/${notesId}/children`) {
        return new Response(JSON.stringify({
          object: 'list',
          has_more: false,
          next_cursor: null,
          results: [{
            object: 'block',
            id: `b_${parsed.pathname}`,
            type: 'bulleted_list_item',
            has_children: false,
            in_trash: false,
            bulleted_list_item: { rich_text: [{ plain_text: 'Key takeaway item' }] },
          }],
        }), { status: 200, headers: { 'Content-Type': 'application/json' } })
      }
      if (parsed.pathname === '/v1/comments' && (options.method || 'GET').toUpperCase() === 'GET') {
        return new Response(JSON.stringify({
          object: 'list',
          has_more: true,
          next_cursor: 'comment_cur_2',
          results: [{
            object: 'comment',
            id: 'cmt_1',
            discussion_id: discussionId,
            parent: { type: 'page_id', page_id: pageId },
            created_time: '2026-12-01T12:00:00.000Z',
            last_edited_time: '2026-12-01T12:00:00.000Z',
            created_by: { object: 'user', id: 'user_1' },
            display_name: { type: 'user', resolved_name: 'Alice' },
            rich_text: [{ plain_text: 'Can you share the slides?' }],
          }],
        }), { status: 200, headers: { 'Content-Type': 'application/json' } })
      }
      if (parsed.pathname === '/v1/comments' && options.method === 'POST') {
        const body = JSON.parse(options.body)
        return new Response(JSON.stringify({
          object: 'comment',
          id: 'cmt_2',
          discussion_id: body.discussion_id || discussionId,
          parent: body.parent || { type: 'page_id', page_id: pageId },
          created_time: '2026-12-01T12:05:00.000Z',
          last_edited_time: '2026-12-01T12:05:00.000Z',
          created_by: { object: 'user', id: 'bot_mn' },
          display_name: {
            type: body.display_name?.type || 'user',
            resolved_name: body.display_name?.custom?.name || 'Alice',
          },
          rich_text: [{ plain_text: body.markdown }],
        }), { status: 200, headers: { 'Content-Type': 'application/json' } })
      }
      throw new Error(`Unexpected fetch URL: ${url}`)
    }

    const app = express()
    app.use(express.json())
    app.use('/api/notion', notionRoutes)
    const jwt = generateToken({ id: testUserId, email: 'test@example.com' })

    // Direct service checks
    const imported = await importMeetingNoteByUri('ntn_mn_token', `https://www.notion.so/Bio-${pageId.replace(/-/g, '')}`)
    assert.equal(imported.id, noteId)
    assert.equal(imported.commentTargetId, pageId)

    const directDetails = await getMeetingNoteDetails('ntn_mn_token', noteId)
    assert.equal(directDetails.transcript.length, 2)
    assert.equal(directDetails.transcript[1].text, '00:15 Bob: Sounds good!')

    const directList = await listMeetingNotes('ntn_mn_token')
    assert.equal(directList.results.length, 1)

    const directComments = await listComments('ntn_mn_token', { blockId: pageId })
    assert.equal(directComments.hasMore, true)
    assert.equal(directComments.nextCursor, 'comment_cur_2')

    const customReply = await createComment('ntn_mn_token', {
      discussionId,
      body: 'Uploaded them!',
      displayNameType: 'custom',
      customDisplayName: 'Willow Study Bot',
    })
    assert.equal(customReply.displayName.type, 'custom')
    assert.equal(customReply.displayName.resolved_name, 'Willow Study Bot')

    // HTTP route checks
    await withServer(app, async (baseUrl) => {
      const listRes = await realFetch(`${baseUrl}/api/notion/meeting-notes`, {
        headers: { Authorization: `Bearer ${jwt}` },
      })
      assert.equal(listRes.status, 200)
      const listJson = await listRes.json()
      assert.equal(listJson.results[0].title, 'Biology Study Group')

      const detailRes = await realFetch(`${baseUrl}/api/notion/meeting-notes/${noteId}`, {
        headers: { Authorization: `Bearer ${jwt}` },
      })
      assert.equal(detailRes.status, 200)
      const detailJson = await detailRes.json()
      assert.equal(detailJson.transcript.length, 2)

      const commentsRes = await realFetch(`${baseUrl}/api/notion/comments?blockId=${pageId}`, {
        headers: { Authorization: `Bearer ${jwt}` },
      })
      assert.equal(commentsRes.status, 200)
      const commentsJson = await commentsRes.json()
      assert.equal(commentsJson.results[0].displayName.resolved_name, 'Alice')

      const postRes = await realFetch(`${baseUrl}/api/notion/comments`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${jwt}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ discussionId, body: 'Great notes!', displayNameType: 'user' }),
      })
      assert.equal(postRes.status, 201)
      const postJson = await postRes.json()
      assert.equal(postJson.comment.discussionId, discussionId)
    })
  })
})
