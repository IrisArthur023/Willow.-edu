export function getGoogleOAuthConfig() {
  const clean = (value) => value?.trim()?.replace(/^["']|["']$/g, '').trim()
  const clientId = clean(process.env.GOOGLE_CLIENT_ID)
  const clientSecret = clean(process.env.GOOGLE_CLIENT_SECRET)
  const tokenUri = 'https://oauth2.googleapis.com/token'
  const authUri = 'https://accounts.google.com/o/oauth2/v2/auth'
  const projectId = clean(process.env.GOOGLE_PROJECT_ID) || undefined

  if (!clientId || !clientSecret) {
    throw new Error('Google OAuth credentials are missing. Set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET in environment variables.')
  }

  const rawRedirectUri = clean(process.env.GOOGLE_REDIRECT_URI)
  const rawDriveRedirectUri = clean(process.env.GOOGLE_DRIVE_REDIRECT_URI)
  const rawSignInRedirectUri = clean(process.env.GOOGLE_SIGNIN_REDIRECT_URI)
  const rawTasksRedirectUri = clean(process.env.GOOGLE_TASKS_REDIRECT_URI)
  const isProduction = process.env.NODE_ENV === 'production'
  if (isProduction && (!rawRedirectUri || !rawSignInRedirectUri)) {
    throw new Error('GOOGLE_REDIRECT_URI and GOOGLE_SIGNIN_REDIRECT_URI are required in production.')
  }

  const redirectUri = rawRedirectUri || 'http://localhost:5000/api/study/calendar/callback'
  const driveRedirectUri = rawDriveRedirectUri || 'http://localhost:5000/api/drive/callback'
  const signInRedirectUri = rawSignInRedirectUri || 'http://localhost:5000/api/auth/google/callback'
  const tasksRedirectUri = rawTasksRedirectUri || 'http://localhost:5000/api/study/integrations/google/callback'

  return {
    clientId,
    clientSecret,
    tokenUri,
    authUri,
    projectId,
    redirectUri,
    driveRedirectUri,
    signInRedirectUri,
    tasksRedirectUri,
  }
}

export function buildGoogleAuthorizationUrl({ clientId, redirectUri, scope, state, prompt = 'consent' }) {
  const url = new URL('https://accounts.google.com/o/oauth2/v2/auth')
  url.search = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    response_type: 'code',
    scope,
    access_type: 'offline',
    prompt,
    include_granted_scopes: 'true',
    state,
  }).toString()
  return url.toString()
}

export async function exchangeGoogleCode({ code, redirectUri }) {
  const { clientId, clientSecret, tokenUri } = getGoogleOAuthConfig()
  const response = await fetch(tokenUri, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      code,
      client_id: clientId,
      client_secret: clientSecret,
      redirect_uri: redirectUri,
      grant_type: 'authorization_code',
    }),
  })
  const tokens = await response.json().catch(() => ({}))
  if (!response.ok || !tokens.access_token) {
    throw new Error(tokens.error_description || tokens.error || `Google token exchange failed with status ${response.status}.`)
  }
  return tokens
}

export async function refreshGoogleAccessToken(refreshToken) {
  if (!refreshToken) throw new Error('No Google refresh token provided.')
  const { clientId, clientSecret, tokenUri } = getGoogleOAuthConfig()
  const response = await fetch(tokenUri, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: clientId,
      client_secret: clientSecret,
      refresh_token: refreshToken,
      grant_type: 'refresh_token',
    }),
  })
  const tokens = await response.json().catch(() => ({}))
  if (!response.ok || !tokens.access_token) {
    const err = new Error(tokens.error_description || tokens.error || `Google token refresh failed with status ${response.status}.`)
    err.status = response.status
    err.oauthError = tokens.error || null
    throw err
  }
  return tokens
}

export async function verifyGoogleIdToken(idToken) {
  if (!idToken) throw new Error('No Google identity token provided.')
  const { clientId } = getGoogleOAuthConfig()
  const response = await fetch(`https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(idToken)}`)
  const claims = await response.json().catch(() => ({}))
  const expiry = Number(claims.exp) * 1000
  if (
    !response.ok || claims.aud !== clientId ||
    !['accounts.google.com', 'https://accounts.google.com'].includes(claims.iss) ||
    !claims.sub || !claims.email || ![true, 'true'].includes(claims.email_verified) || expiry <= Date.now()
  ) {
    throw new Error(claims.error_description || claims.error || 'Google identity token could not be verified.')
  }
  return claims
}
