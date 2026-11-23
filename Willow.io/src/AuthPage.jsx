import { useState } from 'react'
import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  GoogleAuthProvider,
  signInWithPopup,
  updateProfile,
} from 'firebase/auth'
import { auth } from './Auth/firebase'
import { useAuth } from './AuthContext'

const provider = new GoogleAuthProvider()

export default function AuthPage() {
  const { login } = useAuth()
  const [mode, setMode] = useState('signin') // 'signin' | 'signup'
  const [username, setUsername] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  async function handleSubmit(e) {
    e.preventDefault()
    setError('')
    setLoading(true)
    try {
      if (mode === 'signup') {
        const cleanUsername = username.trim()
        if (!cleanUsername) {
          setError('Please choose a username.')
          setLoading(false)
          return
        }
        if (cleanUsername.length < 2) {
          setError('Username must be at least 2 characters.')
          setLoading(false)
          return
        }
        const cleanEmail = email.trim()
        if (!cleanEmail.includes('@') || !cleanEmail.includes('.')) {
          setError('Please enter a valid email address.')
          setLoading(false)
          return
        }
        if (password.length < 6) {
          setError('Password must be at least 6 characters.')
          setLoading(false)
          return
        }
        const cred = await createUserWithEmailAndPassword(auth, cleanEmail, password)
        if (cred.user) {
          try {
            await updateProfile(cred.user, { displayName: cleanUsername })
          } catch (profileErr) {
            console.warn('Could not set displayName on Firebase user:', profileErr)
          }

          // Cache username in local lookup maps for instant client access and username login
          try {
            localStorage.setItem(`willow_user_${cred.user.uid}_username`, cleanUsername)
            localStorage.setItem(`willow_user_${cleanEmail.toLowerCase()}_username`, cleanUsername)
            const lookups = JSON.parse(localStorage.getItem('willow_username_lookup') || '{}')
            lookups[cleanUsername.toLowerCase()] = cleanEmail.toLowerCase()
            localStorage.setItem('willow_username_lookup', JSON.stringify(lookups))
          } catch (_) {}

          login({
            ...cred.user,
            uid: cred.user.uid,
            id: cred.user.uid,
            email: cred.user.email,
            username: cleanUsername,
            displayName: cleanUsername,
            name: cleanUsername,
          })
        }
      } else {
        const inputVal = email.trim()
        if (!inputVal) {
          setError('Please enter your email or username.')
          setLoading(false)
          return
        }

        let targetEmail = inputVal
        // If no @ symbol, resolve username to email
        if (!targetEmail.includes('@')) {
          const lookups = JSON.parse(localStorage.getItem('willow_username_lookup') || '{}')
          const matched = lookups[targetEmail.toLowerCase()]
          if (matched) {
            targetEmail = matched
          } else {
            let found = null
            for (let i = 0; i < localStorage.length; i++) {
              const k = localStorage.key(i)
              if (k && k.endsWith('_username')) {
                const v = localStorage.getItem(k)
                if (v && v.toLowerCase() === targetEmail.toLowerCase()) {
                  if (k.includes('@')) {
                    found = k.replace('willow_user_', '').replace('_username', '')
                    break
                  }
                }
              }
            }
            if (found) {
              targetEmail = found
            } else {
              setError('Username not found. Please sign in with your registered email.')
              setLoading(false)
              return
            }
          }
        }

        const cred = await signInWithEmailAndPassword(auth, targetEmail, password)
        if (cred.user) {
          const storedUsername =
            localStorage.getItem(`willow_user_${cred.user.uid}_username`) ||
            (cred.user.email ? localStorage.getItem(`willow_user_${cred.user.email.toLowerCase()}_username`) : null) ||
            cred.user.displayName ||
            cred.user.email?.split('@')[0]
          login({
            ...cred.user,
            uid: cred.user.uid,
            id: cred.user.uid,
            email: cred.user.email,
            username: storedUsername,
            displayName: storedUsername,
            name: storedUsername,
          })
        }
      }
    } catch (err) {
      setError(friendlyError(err.code || err.message))
    } finally {
      setLoading(false)
    }
  }

  async function handleGoogle() {
    setError('')
    setLoading(true)
    try {
      const cred = await signInWithPopup(auth, provider)
      if (cred.user) {
        const gUsername = cred.user.displayName || cred.user.email?.split('@')[0] || 'Student'
        try {
          localStorage.setItem(`willow_user_${cred.user.uid}_username`, gUsername)
          if (cred.user.email) {
            localStorage.setItem(`willow_user_${cred.user.email.toLowerCase()}_username`, gUsername)
            const lookups = JSON.parse(localStorage.getItem('willow_username_lookup') || '{}')
            lookups[gUsername.toLowerCase()] = cred.user.email.toLowerCase()
            localStorage.setItem('willow_username_lookup', JSON.stringify(lookups))
          }
        } catch (_) {}

        login({
          ...cred.user,
          uid: cred.user.uid,
          id: cred.user.uid,
          email: cred.user.email,
          username: gUsername,
          displayName: gUsername,
          name: gUsername,
        })
      }
    } catch (err) {
      setError(friendlyError(err.code || err.message))
    } finally {
      setLoading(false)
    }
  }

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

        <button className="btn-google" onClick={handleGoogle} disabled={loading} type="button">
          <svg width="18" height="18" viewBox="0 0 18 18" fill="none">
            <path d="M17.64 9.2c0-.637-.057-1.251-.164-1.84H9v3.481h4.844c-.209 1.125-.843 2.078-1.796 2.717v2.258h2.908c1.702-1.567 2.684-3.875 2.684-6.615z" fill="#4285F4" />
            <path d="M9 18c2.43 0 4.467-.806 5.956-2.184l-2.908-2.258c-.806.54-1.837.86-3.048.86-2.344 0-4.328-1.584-5.036-3.711H.957v2.332A8.997 8.997 0 0 0 9 18z" fill="#34A853" />
            <path d="M3.964 10.707A5.41 5.41 0 0 1 3.682 9c0-.593.102-1.17.282-1.707V4.961H.957A8.996 8.996 0 0 0 0 9c0 1.452.348 2.827.957 4.039l3.007-2.332z" fill="#FBBC05" />
            <path d="M9 3.58c1.321 0 2.508.454 3.44 1.345l2.582-2.58C13.463.891 11.426 0 9 0A8.997 8.997 0 0 0 .957 4.961L3.964 7.293C4.672 5.166 6.656 3.58 9 3.58z" fill="#EA4335" />
          </svg>
          Continue with Google
        </button>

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

function friendlyError(code) {
  switch (code) {
    case 'auth/email-already-in-use':
      return 'That email is already registered. Sign in instead.'
    case 'auth/invalid-email':
      return 'Please enter a valid email address.'
    case 'auth/weak-password':
      return 'Password must be at least 6 characters.'
    case 'auth/user-not-found':
    case 'auth/wrong-password':
    case 'auth/invalid-credential':
    case 'auth/invalid-login-credentials':
      return 'Incorrect email, username, or password.'
    case 'auth/too-many-requests':
      return 'Too many attempts. Please wait a moment.'
    case 'auth/operation-not-allowed':
      return 'Sign-in method is not enabled. Please enable Email/Password (and Google) in your Firebase Console (Authentication > Sign-in method).'
    case 'auth/unauthorized-domain':
      return 'This domain is not authorized. Please add localhost to Authorized Domains in Firebase Console (Authentication > Settings).'
    case 'auth/network-request-failed':
      return 'Network error. Please check your internet connection.'
    case 'auth/api-key-not-valid':
    case 'auth/invalid-api-key':
      return 'Firebase API key is not valid. Please check your Firebase configuration.'
    case 'auth/popup-closed-by-user':
      return ''
    case 'auth/popup-blocked':
      return 'Popup was blocked by your browser. Please allow popups for sign-in.'
    default:
      if (typeof code === 'string' && code.startsWith('auth/')) {
        return `Firebase error: ${code}`
      }
      return code || 'Something went wrong. Please try again.'
  }
}
