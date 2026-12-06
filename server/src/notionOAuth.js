const NOTION_OAUTH_AUTHORIZE_URL = 'https://api.notion.com/v1/oauth/authorize'
const NOTION_OAUTH_TOKEN_URL = 'https://api.notion.com/v1/oauth/token'
const NOTION_API_BASE_URL = 'https://api.notion.com/v1'
export const DEFAULT_NOTION_API_VERSION = '2026-03-11'

function cleanEnv(value) {
  return value?.trim()?.replace(/^["']|["']$/g, '') || ''
}

export function getNotionApiVersion() {
  return cleanEnv(process.env.NOTION_API_VERSION) || DEFAULT_NOTION_API_VERSION
}

function parseAuthorizationUrlConfig() {
  const raw = cleanEnv(process.env.NOTION_AUTHORIZATION_URL)
  if (!raw) return null
  try {
    const parsed = new URL(raw)
    return {
      raw,
      authorizeUri: `${parsed.origin}${parsed.pathname}`,
      clientId: parsed.searchParams.get('client_id') || '',
      redirectUri: parsed.searchParams.get('redirect_uri') || '',
      owner: parsed.searchParams.get('owner') || 'user',
    }
  } catch {
    return null
  }
}

export function getNotionOAuthConfig() {
  const authUrlConfig = parseAuthorizationUrlConfig()
  const clientId = cleanEnv(process.env.NOTION_CLIENT_ID) || authUrlConfig?.clientId || ''
  const clientSecret = cleanEnv(process.env.NOTION_CLIENT_SECRET)
  const isProduction = process.env.NODE_ENV === 'production'
  const configuredRedirectUri = cleanEnv(process.env.NOTION_REDIRECT_URI) || authUrlConfig?.redirectUri || ''

  if (!clientId || !clientSecret) {
    throw new Error('Notion OAuth credentials are missing. Set NOTION_CLIENT_ID and NOTION_CLIENT_SECRET in server environment variables.')
  }

  if (isProduction && !configuredRedirectUri) {
    throw new Error('NOTION_REDIRECT_URI is required in production.')
  }

  const redirectUri = configuredRedirectUri || 'http://localhost:5000/api/notion/callback'
  const authorizeUri = authUrlConfig?.authorizeUri || NOTION_OAUTH_AUTHORIZE_URL
  const owner = authUrlConfig?.owner || 'user'

  return {
    clientId,
    clientSecret,
    redirectUri,
    authorizeUri,
    owner,
    authorizationUrl: buildNotionAuthorizationUrl({ clientId, redirectUri, owner, authorizeUri }),
    tokenUri: NOTION_OAUTH_TOKEN_URL,
    notionVersion: getNotionApiVersion(),
  }
}

export function buildNotionAuthorizationUrl({
  clientId,
  redirectUri,
  state,
  owner = 'user',
  authorizeUri = NOTION_OAUTH_AUTHORIZE_URL,
}) {
  const url = new URL(authorizeUri)
  const params = new URLSearchParams({
    client_id: clientId,
    response_type: 'code',
    owner,
    redirect_uri: redirectUri,
  })
  if (state) params.set('state', state)
  url.search = params.toString()
  return url.toString()
}

async function postNotionTokenEndpoint(bodyPayload) {
  const { clientId, clientSecret, tokenUri, notionVersion } = getNotionOAuthConfig()
  const basicAuth = Buffer.from(`${clientId}:${clientSecret}`, 'utf8').toString('base64')

  const response = await fetch(tokenUri, {
    method: 'POST',
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
      Authorization: `Basic ${basicAuth}`,
      'Notion-Version': notionVersion,
    },
    body: JSON.stringify(bodyPayload),
  })

  const data = await response.json().catch(() => ({}))
  if (!response.ok || !data.access_token) {
    const oauthError = data.error || ''
    const message = data.error_description || data.message || oauthError || `Notion token request failed with status ${response.status}.`
    const error = new Error(message)
    error.status = response.status
    error.oauthError = oauthError
    throw error
  }

  return data
}

export async function exchangeNotionCode({ code, redirectUri }) {
  if (!code) throw new Error('Authorization code is required.')
  return postNotionTokenEndpoint({
    grant_type: 'authorization_code',
    code,
    redirect_uri: redirectUri,
  })
}

export async function refreshNotionToken(refreshToken) {
  if (!refreshToken) throw new Error('Notion refresh token is required.')
  return postNotionTokenEndpoint({
    grant_type: 'refresh_token',
    refresh_token: refreshToken,
  })
}

export async function notionApiRequest(path, { accessToken, ...options } = {}) {
  if (!accessToken) {
    const err = new Error('Missing Notion access token.')
    err.status = 401
    throw err
  }

  const normalizedPath = String(path || '').replace(/^\/+/, '')
  const response = await fetch(`${NOTION_API_BASE_URL}/${normalizedPath}`, {
    ...options,
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Notion-Version': getNotionApiVersion(),
      'Content-Type': 'application/json',
      ...options.headers,
    },
  })

  const body = await response.json().catch(() => ({}))
  if (!response.ok) {
    const error = new Error(body.message || `Notion returned ${response.status}.`)
    error.status = response.status
    error.notionCode = body.code || ''
    throw error
  }

  return body
}

export async function fetchNotionSelf(accessToken) {
  return notionApiRequest('users/me', { accessToken, method: 'GET' })
}
