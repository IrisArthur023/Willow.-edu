import { useState } from 'react'
import { GoogleOAuthProvider, GoogleLogin } from '@react-oauth/google'
import { useAuth } from './AuthContext'

// ---------------------------------------------------------------------------
// Credential helpers — no Firebase SDK, pure localStorage + optional REST API
// ---------------------------------------------------------------------------

/** Lightweight password hash using SubtleCrypto (SHA-256). */
async function hashPassword(password) {
  const buf = await crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(password)
  )
  return Array.from(new Uint8Array(buf))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
}

/** Read the local credential store. */
function readCredentials() {
  try {
    return JSON.parse(localStorage.getItem('willow_credentials') || '{}')
  } catch {
    return {}
  }
}

/** Write a user record into the local credential store. */
function writeCredential(email, record) {
  const store = readCredentials()
  store[email.toLowerCase()] = record
  localStorage.setItem('willow_credentials', JSON.stringify(store))
}

/** Decode the Google JWT id_token payload (no verification needed client-side). */
function decodeGoogleJwt(token) {
  try {
    const payload = token.split('.')[1]
    return JSON.parse(atob(payload.replace(/-/g, '+').replace(/_/g, '/')))
  } catch {
    return {}
  }
}

// ---------------------------------------------------------------------------
// Google OAuth client id — set VITE_GOOGLE_CLIENT_ID in your .env
// ---------------------------------------------------------------------------
const GOOGLE_CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID || ''

// ---------------------------------------------------------------------------
// AuthPage component
// ---------------------------------------------------------------------------
export default function AuthPage() {
  const { login } = useAuth()
  const [mode, setMode] = useState('signin') // 'signin' | 'signup'
  const [username, setUsername] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  // ── Email / password sign-up ──────────────────────────────────────────────
  async function handleSignUp() {
    const cleanUsername = username.trim()
    const cleanEmail = email.trim().toLowerCase()

    if (cleanUsername.length < 2) {
      setError('Username must be at least 2 characters.')
      return
    }
    if (!cleanEmail.includes('@') || !cleanEmail.includes('.')) {
      setError('Please enter a valid email address.')
      return
    }
    if (password.length < 6) {
      setError('Password must be at least 6 characters.')
      return
    }

    const store = readCredentials()
    if (store[cleanEmail]) {
      setError('That email is already registered. Sign in instead.')
      return
    }

    const hashed = await hashPassword(password)
    const uid = `local_${Date.now()}_${Math.random().toString(36).slice(2)}`

    writeCredential(cleanEmail, { uid, email: cleanEmail, username: cleanUsername, passwordHash: hashed })

    // Also persist username lookup for username-based login
    try {
      localStorage.setItem(`willow_user_${uid}_username`, cleanUsername)
      localStorage.setItem(`willow_user_${cleanEmail}_username`, cleanUsername)
      const lookups = JSON.parse(localStorage.getItem('willow_username_lookup') || '{}')
      lookups[cleanUsername.toLowerCase()] = cleanEmail
      localStorage.setItem('willow_username_lookup', JSON.stringify(lookups))
    } catch (_) {}

    login({ uid, id: uid, email: cleanEmail, username: cleanUsername, displayName: cleanUsername, name: cleanUsername })
  }

  // ── Email / username sign-in ──────────────────────────────────────────────
  async function handleSignIn() {
    let inputVal = email.trim()
    if (!inputVal) {
      setError('Please enter your email or username.')
      return
    }

    let targetEmail = inputVal.toLowerCase()

    // Resolve username → email
    if (!targetEmail.includes('@')) {
      const lookups = JSON.parse(localStorage.getItem('willow_username_lookup') || '{}')
      const matched = lookups[targetEmail]
      if (matched) {
        targetEmail = matched
      } else {
        setError('Username not found. Please sign in with your registered email.')
        return
      }
    }

    const store = readCredentials()
    const record = store[targetEmail]
    if (!record) {
      setError('No account found for that email. Sign up first.')
      return
    }

    const hashed = await hashPassword(password)
    if (hashed !== record.passwordHash) {
      setError('Incorrect password.')
      return
    }

    login({
      uid: record.uid,
      id: record.uid,
      email: record.email,
      username: record.username,
      displayName: record.username,
      name: record.username,
    })
  }

  async function handleSubmit(e) {
    e.preventDefault()
    setError('')
    setLoading(true)
    try {
      if (mode === 'signup') {
        await handleSignUp()
      } else {
        await handleSignIn()
      }
    } catch (err) {
      console.error('Auth error:', err)
      setError('Something went wrong. Please try again.')
    } finally {
      setLoading(false)
    }
  }

  // ── Google OAuth ──────────────────────────────────────────────────────────
  function handleGoogleSuccess(credentialResponse) {
    try {
      const payload = decodeGoogleJwt(credentialResponse.credential)
      const uid = `google_${payload.sub}`
      const gUsername = payload.name || payload.email?.split('@')[0] || 'Student'
      const gEmail = payload.email || ''

      try {
        localStorage.setItem(`willow_user_${uid}_username`, gUsername)
        if (gEmail) {
          localStorage.setItem(`willow_user_${gEmail.toLowerCase()}_username`, gUsername)
          const lookups = JSON.parse(localStorage.getItem('willow_username_lookup') || '{}')
          lookups[gUsername.toLowerCase()] = gEmail.toLowerCase()
          localStorage.setItem('willow_username_lookup', JSON.stringify(lookups))
        }
      } catch (_) {}

      login({ uid, id: uid, email: gEmail, username: gUsername, displayName: gUsername, name: gUsername })
    } catch (err) {
      console.error('Google sign-in decode error:', err)
      setError('Google sign-in failed. Please try again.')
    }
  }

  function handleGoogleError() {
    setError('Google sign-in failed or was cancelled.')
  }

  // ── Render ────────────────────────────────────────────────────────────────
  return (
    <div className="auth-page">
      <div className="auth-card">
        <div className="auth-logo">
          <svg className="w-mark" xmlns="http://www.w3.org/2000/svg" viewBox="124 190 490 356" aria-label="Willow">
            <defs>
              <path id="slab-a" d="M188 210 L331 407 C340 420 344 436 340 452 C338 459 335 465 331 470 L301 520 Q298 526 294 520 L160 326 C150 312 144 298 146 282 C148 268 154 258 162 248 Z" />
            </defs>
            <g fill="currentColor">
              <use href="#slab-a" />
              <use href="#slab-a" x="169" />
              <path d="M546 210 L585 262 C594 274 594 296 585 308 L548 365 Q546 368 544 365 L506 310 C497 297 497 275 507 262 Z" />
            </g>
          </svg>
          <span className="auth-brand">Willow</span>
        </div>

        <h1 className="auth-heading">
          {mode === 'signin' ? 'Welcome back.' : 'Start learning.'}
        </h1>
        <p className="auth-sub">
          {mode === 'signin'
            ? 'Sign in with your email or username.'
            : 'Create your free Willow account with a username.'}
        </p>

        {/* Google sign-in */}
        {GOOGLE_CLIENT_ID ? (
          <GoogleOAuthProvider clientId={GOOGLE_CLIENT_ID}>
            <div className="google-btn-wrap">
              <GoogleLogin
                onSuccess={handleGoogleSuccess}
                onError={handleGoogleError}
                useOneTap={false}
                shape="rectangular"
                theme="filled_black"
                text="continue_with"
                width="100%"
              />
            </div>
          </GoogleOAuthProvider>
        ) : (
          <p className="auth-notice">
            ℹ️ Google sign-in is not configured. Set{' '}
            <code>VITE_GOOGLE_CLIENT_ID</code> in your <code>.env</code> to
            enable it.
          </p>
        )}

        {/* Guest mode */}
        <button
          type="button"
          className="btn-google"
          style={{ marginTop: 8, background: '#1c1916', color: '#e6ded2', border: '1px solid #38332c' }}
          onClick={() => {
            login({
              uid: 'guest_student',
              id: 'guest_student',
              email: 'student@willow.edu',
              username: 'Student',
              displayName: 'Student',
              name: 'Student',
              localOnly: true,
            })
          }}
        >
          Explore Planner as Guest →
        </button>

        <div className="auth-divider"><span>or</span></div>

        <form onSubmit={handleSubmit} className="auth-form" noValidate>
          {mode === 'signup' && (
            <>
              <label htmlFor="auth-username">Username</label>
              <input
                id="auth-username"
                type="text"
                value={username}
                onChange={e => setUsername(e.target.value)}
                placeholder="e.g. alex24"
                required
                autoComplete="username"
              />
            </>
          )}

          <label htmlFor="auth-email">
            {mode === 'signup' ? 'Email' : 'Email or Username'}
          </label>
          <input
            id="auth-email"
            type={mode === 'signup' ? 'email' : 'text'}
            value={email}
            onChange={e => setEmail(e.target.value)}
            placeholder={mode === 'signup' ? 'you@example.com' : 'you@example.com or username'}
            required
            autoComplete={mode === 'signup' ? 'email' : 'username'}
          />

          <label htmlFor="auth-password">Password</label>
          <input
            id="auth-password"
            type="password"
            value={password}
            onChange={e => setPassword(e.target.value)}
            placeholder={mode === 'signup' ? 'Min. 6 characters' : ''}
            required
            autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
          />

          {error && <p className="auth-error" role="alert">{error}</p>}

          <button type="submit" className="btn-primary" disabled={loading}>
            {loading ? 'Please wait…' : mode === 'signin' ? 'Sign in' : 'Create account'}
          </button>
        </form>

        <p className="auth-toggle">
          {mode === 'signin' ? "Don't have an account? " : 'Already have an account? '}
          <button onClick={() => { setMode(mode === 'signin' ? 'signup' : 'signin'); setError('') }} type="button">
            {mode === 'signin' ? 'Sign up free' : 'Sign in'}
          </button>
        </p>
      </div>

      <p className="auth-tagline">do it tired.</p>
    </div>
  )
}
