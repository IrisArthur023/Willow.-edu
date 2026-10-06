import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'
import AuthPage from './AuthPage.jsx'
import { AuthProvider, useAuth } from './AuthContext.jsx'

function Root() {
  const { user } = useAuth()
  if (user === undefined) return <LoadingScreen/>
  if (!user) return <AuthPage/>
  return <App/>
}

function LoadingScreen() {
  return (
    <div className="loading-screen" aria-live="polite" aria-label="Loading Willow">
      <svg className="w-mark loading-mark" xmlns="http://www.w3.org/2000/svg" viewBox="124 190 490 356" aria-hidden="true">
        <defs>
          <path id="slab-l" d="M188 210 L331 407 C340 420 344 436 340 452 C338 459 335 465 331 470 L301 520 Q298 526 294 520 L160 326 C150 312 144 298 146 282 C148 268 154 258 162 248 Z"/>
        </defs>
        <g fill="currentColor">
          <use href="#slab-l"/>
          <use href="#slab-l" x="169"/>
          <path d="M546 210 L585 262 C594 274 594 296 585 308 L548 365 Q546 368 544 365 L506 310 C497 297 497 275 507 262 Z"/>
        </g>
      </svg>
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
