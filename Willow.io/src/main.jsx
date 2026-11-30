import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'
import AuthPage from './AuthPage.jsx'
import { AuthProvider, useAuth } from './AuthContext.jsx'
import { GroveIcon } from './components/GroveLogo.jsx'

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
    <AuthProvider>
      <Root/>
    </AuthProvider>
  </StrictMode>
)
