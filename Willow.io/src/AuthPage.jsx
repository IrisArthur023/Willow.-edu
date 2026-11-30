import { useState } from 'react'
import { GoogleLogin, GoogleOAuthProvider } from '@react-oauth/google'
import { useLocation } from 'wouter'
import { useAuth } from './AuthContext'
import { authApi } from './services/api'
import { authErrorMessage } from './services/authErrors'

const GOOGLE_CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID || ''

export default function AuthPage() {
  const { login } = useAuth()
  const [, setLocation] = useLocation()
  const [mode, setMode] = useState('signin')
  const [username, setUsername] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  async function submit(event) {
    event.preventDefault()
    setError('')
    const cleanEmail = email.trim().toLowerCase()
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) return setError('Enter a valid email address.')
    if (mode === 'signup' && username.trim().length < 2) return setError('Your name must be at least two characters.')
    if (!password) return setError('Enter your password.')
    if (mode === 'signup' && password.length < 8) return setError('Use a password with at least eight characters.')
    setLoading(true)
    try {
      const result = mode === 'signup'
        ? await authApi.signUp(cleanEmail, password, username.trim())
        : await authApi.signIn(cleanEmail, password)
      login(result)
      if (mode === 'signup') setLocation('/onboarding')
    } catch (requestError) {
      setError(authErrorMessage(requestError, mode))
    } finally { setLoading(false) }
  }

  async function continueAsGuest() {
    setLoading(true)
    setError('')
    try { login(await authApi.continueAsGuest()); setLocation('/') }
    catch (requestError) { setError(authErrorMessage(requestError, 'signin')) }
    finally { setLoading(false) }
  }

  async function signInGoogle(response) {
    if (!response?.credential) return setError('Google did not return a sign-in credential.')
    setLoading(true)
    setError('')
    try { login(await authApi.signInGoogle(response.credential)); setLocation('/') }
    catch (requestError) { setError(authErrorMessage(requestError, 'signin')) }
    finally { setLoading(false) }
  }

  return (
    <div className="grove-auth-screen">
      <div className="grove-auth-bg" aria-hidden="true" />
      <div className="grove-auth-container">
        <section className="grove-auth-hero-col">
          <div className="grove-auth-brand-tag">GROVE</div>
          <div className="grove-auth-hero-center">
            <h1 className="grove-auth-giant-title"><span className="grove-title-white">STUDY.</span><span className="grove-title-green">GROW.</span></h1>
            <p className="grove-auth-hero-sub">A calmer place to make a plan, find your focus, and move toward the future you want.</p>
          </div>
          <div className="grove-auth-hero-footer">Study, plan, grow. Your progress belongs to you.</div>
        </section>
        <section className="grove-auth-card-col">
          <div className="grove-auth-glass-card">
            <div className="grove-auth-step-row"><span className="grove-auth-step-text">{mode === 'signup' ? 'Create your account' : 'Welcome back'}</span><div className="grove-auth-step-track"><div className="grove-auth-step-fill" style={{ width: '100%' }} /></div></div>
            <div className="grove-auth-tab-pill">
              <button type="button" className={`grove-auth-pill-tab ${mode === 'signin' ? 'active' : ''}`} onClick={() => { setMode('signin'); setError('') }}>Sign in</button>
              <button type="button" className={`grove-auth-pill-tab ${mode === 'signup' ? 'active' : ''}`} onClick={() => { setMode('signup'); setError('') }}>Create account</button>
            </div>
            <h2 className="grove-auth-card-heading">{mode === 'signup' ? 'Start your Grove' : 'Welcome back'}</h2>
            <p className="grove-auth-card-subheading">{mode === 'signup' ? 'Your next step starts here.' : 'Sign in to pick up where you left off.'}</p>
            {GOOGLE_CLIENT_ID && <div className="grove-auth-google-wrapper"><GoogleOAuthProvider clientId={GOOGLE_CLIENT_ID}><GoogleLogin onSuccess={signInGoogle} onError={() => setError('Google sign-in was cancelled or could not be completed.')} text="continue_with" shape="rectangular" theme="outline" size="large" width="320" /></GoogleOAuthProvider></div>}
            <div className="grove-auth-or-divider"><span>or use email</span></div>
            <form onSubmit={submit} className="grove-auth-form-body" noValidate>
              {mode === 'signup' && <div className="grove-auth-field-group"><label htmlFor="auth-username">Name</label><input id="auth-username" type="text" value={username} onChange={event => setUsername(event.target.value)} placeholder="Ama" autoComplete="name" required /></div>}
              <div className="grove-auth-field-group"><label htmlFor="auth-email">Email</label><input id="auth-email" type="email" value={email} onChange={event => setEmail(event.target.value)} placeholder="name@school.edu" autoComplete="email" required /></div>
              <div className="grove-auth-field-group"><label htmlFor="auth-password">Password</label><input id="auth-password" type="password" value={password} onChange={event => setPassword(event.target.value)} placeholder="At least 8 characters" autoComplete={mode === 'signup' ? 'new-password' : 'current-password'} required /></div>
              {error && <p className="grove-auth-error-msg" role="alert">{error}</p>}
              <button type="submit" className="grove-auth-submit-btn" disabled={loading}>{loading ? 'Please wait…' : mode === 'signup' ? 'Create account' : 'Sign in'}</button>
            </form>
            <button type="button" className="grove-auth-guest-link" onClick={continueAsGuest} disabled={loading}>Continue as guest <span aria-hidden="true">→</span></button>
          </div>
        </section>
      </div>
    </div>
  )
}

