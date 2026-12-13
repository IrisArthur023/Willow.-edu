import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { GoogleOAuthProvider } from '@react-oauth/google'
import './styles/theme.css'
import './index.css'
import './theme.css'
import './mobile.css'
import App from './App.jsx'
import AuthPage from './AuthPage.jsx'
import { AuthProvider, useAuth } from './AuthContext.jsx'
import { GroveIcon } from './components/GroveLogo.jsx'
import { applyTheme, getTheme } from './theme'

// Ensure the app-wide theme attribute is set before first paint.
applyTheme(getTheme())

const GOOGLE_CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID || ''

function Root() {
  const { user } = useAuth()
  if (user === undefined) return <LoadingScreen/>
  if (!user) return <AuthPage/>
  return <App/>
}

function LoadingScreen() {
  return (
    <div className="loading-screen" aria-live="polite" aria-label="Loading Grove">
      <GroveIcon className="loading-mark" size={44} />
    </div>
  )
}

createRoot(document.getElementById('root')).render(
  <StrictMode>
    {GOOGLE_CLIENT_ID ? (
      <GoogleOAuthProvider clientId={GOOGLE_CLIENT_ID}>
        <AuthProvider>
          <Root/>
        </AuthProvider>
      </GoogleOAuthProvider>
    ) : (
      <AuthProvider>
        <Root/>
      </AuthProvider>
    )}
  </StrictMode>
)
