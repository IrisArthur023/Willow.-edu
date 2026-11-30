import { test, describe, beforeEach, afterEach } from 'node:test'
import assert from 'node:assert/strict'
import { getGoogleOAuthConfig, buildGoogleAuthorizationUrl } from '../src/googleOAuth.js'

describe('Google OAuth Configuration Tests', () => {
  const origEnv = { ...process.env }

  beforeEach(() => {
    delete process.env.GOOGLE_CLIENT_ID
    delete process.env.GOOGLE_CLIENT_SECRET
    delete process.env.GOOGLE_REDIRECT_URI
    delete process.env.GOOGLE_SIGNIN_REDIRECT_URI
    delete process.env.NODE_ENV
  })

  afterEach(() => {
    process.env = { ...origEnv }
  })

  test('Throws clear error if GOOGLE_CLIENT_ID or GOOGLE_CLIENT_SECRET is missing', () => {
    assert.throws(
      () => getGoogleOAuthConfig(),
      /Google OAuth credentials are missing/
    )

    process.env.GOOGLE_CLIENT_ID = 'test-id'
    assert.throws(
      () => getGoogleOAuthConfig(),
      /Google OAuth credentials are missing/
    )

    delete process.env.GOOGLE_CLIENT_ID
    process.env.GOOGLE_CLIENT_SECRET = 'test-secret'
    assert.throws(
      () => getGoogleOAuthConfig(),
      /Google OAuth credentials are missing/
    )
  })

  test('Returns correct authUri, tokenUri and default redirect URIs in development', () => {
    process.env.GOOGLE_CLIENT_ID = 'test-client-id'
    process.env.GOOGLE_CLIENT_SECRET = 'test-client-secret'

    const config = getGoogleOAuthConfig()
    assert.equal(config.clientId, 'test-client-id')
    assert.equal(config.clientSecret, 'test-client-secret')
    assert.equal(config.authUri, 'https://accounts.google.com/o/oauth2/v2/auth')
    assert.equal(config.tokenUri, 'https://oauth2.googleapis.com/token')
    assert.equal(config.redirectUri, 'http://localhost:5000/api/study/calendar/callback')
    assert.equal(config.signInRedirectUri, 'http://localhost:5000/api/auth/google/callback')
  })

  test('Requires GOOGLE_REDIRECT_URI and GOOGLE_SIGNIN_REDIRECT_URI in production', () => {
    process.env.GOOGLE_CLIENT_ID = 'test-client-id'
    process.env.GOOGLE_CLIENT_SECRET = 'test-client-secret'
    process.env.NODE_ENV = 'production'

    assert.throws(
      () => getGoogleOAuthConfig(),
      /GOOGLE_REDIRECT_URI and GOOGLE_SIGNIN_REDIRECT_URI are required in production/
    )

    process.env.GOOGLE_REDIRECT_URI = 'https://example.com/api/study/calendar/callback'
    assert.throws(
      () => getGoogleOAuthConfig(),
      /GOOGLE_REDIRECT_URI and GOOGLE_SIGNIN_REDIRECT_URI are required in production/
    )

    process.env.GOOGLE_SIGNIN_REDIRECT_URI = 'https://example.com/api/auth/google/callback'
    const prodConfig = getGoogleOAuthConfig()
    assert.equal(prodConfig.redirectUri, 'https://example.com/api/study/calendar/callback')
    assert.equal(prodConfig.signInRedirectUri, 'https://example.com/api/auth/google/callback')
  })

  test('buildGoogleAuthorizationUrl constructs valid URL with offline access and prompt', () => {
    const urlStr = buildGoogleAuthorizationUrl({
      clientId: 'test-id',
      redirectUri: 'http://localhost:5000/callback',
      scope: 'openid email profile https://www.googleapis.com/auth/calendar.events.readonly',
      state: 'random-state-123',
    })

    const parsed = new URL(urlStr)
    assert.equal(parsed.origin, 'https://accounts.google.com')
    assert.equal(parsed.pathname, '/o/oauth2/v2/auth')
    assert.equal(parsed.searchParams.get('client_id'), 'test-id')
    assert.equal(parsed.searchParams.get('redirect_uri'), 'http://localhost:5000/callback')
    assert.equal(parsed.searchParams.get('response_type'), 'code')
    assert.equal(parsed.searchParams.get('access_type'), 'offline')
    assert.equal(parsed.searchParams.get('prompt'), 'consent')
    assert.equal(parsed.searchParams.get('state'), 'random-state-123')
    assert.equal(parsed.searchParams.get('scope'), 'openid email profile https://www.googleapis.com/auth/calendar.events.readonly')
  })
})
