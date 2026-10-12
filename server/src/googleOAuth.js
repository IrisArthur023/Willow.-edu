import { readFileSync, existsSync, readdirSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const defaultCredentialsFile = fileURLToPath(
  new URL('../client_secret_998362439113-thvfej0kmtmdsg37t1oe9o2g1r1mv8ok.apps.googleusercontent.com.json', import.meta.url),
)

function resolveCredentialsFile() {
  if (process.env.GOOGLE_OAUTH_CLIENT_FILE && existsSync(process.env.GOOGLE_OAUTH_CLIENT_FILE)) {
    return process.env.GOOGLE_OAUTH_CLIENT_FILE
  }
  if (existsSync(defaultCredentialsFile)) {
    return defaultCredentialsFile
  }
  const serverDir = fileURLToPath(new URL('..', import.meta.url))
  try {
    const files = readdirSync(serverDir)
    const clientSecretFile = files.find(f => f.startsWith('client_secret') && f.endsWith('.json'))
    if (clientSecretFile) return path.join(serverDir, clientSecretFile)
  } catch {}
  return null
}

export function getGoogleOAuthConfig() {
  let clientId = process.env.GOOGLE_CLIENT_ID?.trim()?.replace(/^["']|["']$/g, '')
  let clientSecret = process.env.GOOGLE_CLIENT_SECRET?.trim()?.replace(/^["']|["']$/g, '')
  let tokenUri = 'https://oauth2.googleapis.com/token'
  let authUri = 'https://accounts.google.com/o/oauth2/v2/auth'
  let projectId = undefined

  if (!clientId || !clientSecret) {
    const file = resolveCredentialsFile()
    if (file) {
      try {
        const credentials = JSON.parse(readFileSync(file, 'utf8'))
        const web = credentials.web || credentials.installed
        clientId ||= web?.client_id?.trim()
        clientSecret ||= web?.client_secret?.trim()
        tokenUri = web?.token_uri || tokenUri
        authUri = web?.auth_uri || authUri
        projectId = web?.project_id || projectId
      } catch (err) {
        throw new Error(`Failed to read Google OAuth client JSON file: ${err.message}`)
      }
    }
  }

  if (!clientId || !clientSecret) {
    throw new Error('Google OAuth credentials are missing. Set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET in .env or provide a client_secret JSON file.')
  }

  return {
    clientId,
    clientSecret,
    tokenUri,
    authUri,
    projectId,
    redirectUri: process.env.GOOGLE_REDIRECT_URI || 'http://localhost:5000/api/study/calendar/callback',
    signInRedirectUri: process.env.GOOGLE_SIGNIN_REDIRECT_URI || 'http://localhost:5000/api/auth/google/callback',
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
