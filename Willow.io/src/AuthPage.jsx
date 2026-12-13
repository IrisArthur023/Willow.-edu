import { useEffect, useState } from 'react'
import { GoogleLogin, GoogleOAuthProvider } from '@react-oauth/google'
import { useLocation } from 'wouter'
import { useAuth } from './AuthContext'
import { authApi } from './services/api'
import { authErrorMessage } from './services/authErrors'
import { applyTheme, getTheme } from './theme'
import { GroveIcon } from './components/GroveLogo'

const themes = [
  { id: 'dark', name: 'Dark', colors: ['#09162A', '#152947', '#254069', '#3E5982', '#738197', '#F2EFE5', '#B6B3A4', '#FFFFFF'] },
  { id: 'woods', name: 'Woods', colors: ['#314C3B', '#4C6B55', '#6D8C73', '#92AA97', '#BDC9B8', '#E2DED2', '#F7F3EA'] },
  { id: 'mist', name: 'Mist', colors: ['#1E2023', '#47484C', '#4C4E41', '#1E1F22'] },
]

const GOOGLE_CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID || ''

function GoogleGlyph() {
  return (
    <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true" focusable="false">
      <path fill="var(--google-red)" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
      <path fill="var(--google-blue)" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
      <path fill="var(--google-yellow)" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
      <path fill="var(--google-green)" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
    </svg>
  )
}

export default function AuthPage() {
  const { login } = useAuth()
  const [, setLocation] = useLocation()
  const [mode, setMode] = useState('signin')
  const [username, setUsername] = useState('')
  const [accountPurpose, setAccountPurpose] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const [selectedTheme, setSelectedTheme] = useState(getTheme)

  useEffect(() => {
    applyTheme(getTheme())
  }, [])

  function switchMode(next) {
    setMode(next)
    setError('')
  }

  function chooseTheme(theme) {
    setSelectedTheme(theme)
    applyTheme(theme)
  }

  async function submit(event) {
    event.preventDefault()
    setError('')
    const cleanEmail = email.trim().toLowerCase()
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) return setError('Enter a valid email address.')
    if (mode === 'signup' && username.trim().length < 2) return setError('Your name must be at least two characters.')
    if (mode === 'signup' && !accountPurpose) return setError('Choose how you plan to use Grove.')
    if (!password) return setError('Enter your password.')
    if (mode === 'signup' && password.length < 12) return setError('Use a password with at least twelve characters.')
    if (mode === 'signup' && new TextEncoder().encode(password).length > 72) return setError('Use a password no longer than 72 UTF-8 bytes.')
    setLoading(true)
    try {
      const result = mode === 'signup'
        ? await authApi.signUp(cleanEmail, password, username.trim(), accountPurpose)
        : await authApi.signIn(cleanEmail, password)
      login(result)
      setLocation(mode === 'signup' ? '/welcome' : '/')
    } catch (requestError) {
      setError(authErrorMessage(requestError, mode))
    } finally {
      setLoading(false)
    }
  }

  async function continueAsGuest() {
    setLoading(true)
    setError('')
    try {
      login(await authApi.continueAsGuest())
      setLocation('/')
    } catch (requestError) {
      setError(authErrorMessage(requestError, 'signin'))
    } finally {
      setLoading(false)
    }
  }

  async function signInGoogle(response) {
    if (!response?.credential) return setError('Google did not return a sign-in credential.')
    setLoading(true)
    setError('')
    try {
      login(await authApi.signInGoogle(response.credential))
      setLocation('/')
    } catch (requestError) {
      setError(authErrorMessage(requestError, 'signin'))
    } finally {
      setLoading(false)
    }
  }

  const googleButton = GOOGLE_CLIENT_ID ? (
    <GoogleOAuthProvider clientId={GOOGLE_CLIENT_ID}>
      <GoogleLogin
        onSuccess={signInGoogle}
        onError={() => setError('Google sign-in was cancelled or could not be completed.')}
        render={({ onClick, disabled }) => (
          <button
            type="button"
            className="gu-btn gu-btn-outline gu-btn-block gu-google-btn"
            onClick={onClick}
            disabled={disabled || loading}
          >
            <GoogleGlyph /> Continue with Gmail
          </button>
        )}
      />
    </GoogleOAuthProvider>
  ) : (
    <button
      type="button"
      className="gu-btn gu-btn-outline gu-btn-block gu-google-btn"
      onClick={() => setError('Google sign-in is not configured for this build. Use email instead.')}
      disabled={loading}
    >
      <GoogleGlyph /> Continue with Gmail
    </button>
  )

  return (
    <div className="grove-ui gu-screen">
      <div className="gu-col gu-auth-col">
        <header className="gu-auth-head">
          <span className="gu-brand" aria-hidden="true"><GroveIcon size={48} /></span>
          <h1 className="gu-title">{mode === 'signup' ? 'create your account' : 'welcome back'}</h1>
          <p className="gu-subtitle">
            {mode === 'signup'
              ? 'A calmer place to plan your studies and keep your progress.'
              : 'Pick up your timetable, tasks and study log.'}
          </p>
        </header>

        <fieldset className="gu-theme-picker">
          <legend className="gu-label">Choose your theme</legend>
          <div className="gu-theme-options" role="radiogroup" aria-label="Choose your theme">
            {themes.map(theme => (
              <button
                key={theme.id}
                type="button"
                className={`gu-theme-option${selectedTheme === theme.id ? ' is-selected' : ''}`}
                role="radio"
                aria-checked={selectedTheme === theme.id}
                onClick={() => chooseTheme(theme.id)}
              >
                <span className="gu-theme-swatches" aria-hidden="true">
                  {theme.colors.map(color => <span key={color} style={{ backgroundColor: color }} />)}
                </span>
                <span>{theme.name}</span>
              </button>
            ))}
          </div>
        </fieldset>

        {googleButton}

        <div className="gu-or" role="separator">or use your email</div>

        <form onSubmit={submit} className="gu-form" noValidate>
          {mode === 'signup' && (
            <div className="gu-field">
              <label className="gu-label" htmlFor="auth-name">Name<span className="gu-required" aria-hidden="true">*</span></label>
              <input
                id="auth-name"
                className="gu-input"
                type="text"
                value={username}
                onChange={event => setUsername(event.target.value)}
                placeholder="Ama Mensah"
                autoComplete="name"
                required
                aria-required="true"
                aria-invalid={Boolean(error) && username.trim().length < 2}
              />
            </div>
          )}

          {mode === 'signup' && (
            <div className="gu-field">
              <label className="gu-label" htmlFor="auth-purpose">What will you use Grove for?<span className="gu-required" aria-hidden="true">*</span></label>
              <select
                id="auth-purpose"
                className="gu-select"
                value={accountPurpose}
                onChange={event => setAccountPurpose(event.target.value)}
                required
                aria-required="true"
              >
                <option value="">Choose one</option>
                <option value="study_tracking">Study tracking</option>
                <option value="project_management">Project management</option>
              </select>
            </div>
          )}

          <div className="gu-field">
            <label className="gu-label" htmlFor="auth-email">Email<span className="gu-required" aria-hidden="true">*</span></label>
            <input
              id="auth-email"
              className="gu-input"
              type="email"
              value={email}
              onChange={event => setEmail(event.target.value)}
              placeholder="ama@gmail.com"
              autoComplete="email"
              inputMode="email"
              required
              aria-required="true"
            />
          </div>

          <div className="gu-field">
            <label className="gu-label" htmlFor="auth-password">Password<span className="gu-required" aria-hidden="true">*</span></label>
            <input
              id="auth-password"
              className="gu-input"
              type="password"
              value={password}
              onChange={event => setPassword(event.target.value)}
              placeholder={mode === 'signup' ? 'At least 12 characters' : 'Your password'}
              autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
              required
              aria-required="true"
            />
          </div>

          {error && <p className="gu-error" role="alert" aria-live="assertive">{error}</p>}

          <button type="submit" className="gu-btn gu-btn-primary gu-btn-block" disabled={loading}>
            {loading ? 'Please wait…' : mode === 'signup' ? 'Create account' : 'Sign in'}
          </button>
        </form>

        <div className="gu-auth-foot">
          <span className="gu-subtitle">
            {mode === 'signup' ? 'Already have an account?' : 'New here?'}
          </span>
          <button
            type="button"
            className="gu-link"
            onClick={() => switchMode(mode === 'signup' ? 'signin' : 'signup')}
          >
            {mode === 'signup' ? 'Sign in' : 'Create an account'}
          </button>
        </div>

        <button type="button" className="gu-link gu-link--muted" onClick={continueAsGuest} disabled={loading}>
          Continue as guest
        </button>
      </div>
    </div>
  )
}

