import React, { useState, useEffect } from 'react'
import { Route, Switch, useLocation, Redirect } from 'wouter'
import { useAuth } from './AuthContext'
import { studyApi } from './services/studyApi'
import CapsuleNavBar from './components/CapsuleNavBar'
import FocusView from './views/Focus/FocusView'
import NotesView from './views/NotesView'
import ResearchView from './views/ResearchView'
import PodsView from './views/PodsView'
import OnboardingView from './views/OnboardingView'
import SettingsRouter from './views/SettingsRouter'

export default function App() {
  const { user } = useAuth()
  const [location, setLocation] = useLocation()
  const [checkedOnboarding, setCheckedOnboarding] = useState(false)

  const userId = user?.uid || user?.id
  const inOnboarding = location.startsWith('/onboarding')

  // Check onboarding once after sign-in, and once more when the student leaves
  // /onboarding. (The old version re-fetched on every page change.)
  useEffect(() => {
    if (!userId || inOnboarding) return
    let cancelled = false
    studyApi
      .getStudyPlan(userId)
      .then((plan) => {
        if (cancelled) return
        if (!plan || !plan.onboardingCompleted) setLocation('/onboarding', { replace: true })
        setCheckedOnboarding(true)
      })
      .catch(() => {
        // If the check fails, let the student in rather than trapping them.
        if (!cancelled) setCheckedOnboarding(true)
      })
    return () => {
      cancelled = true
    }
  }, [userId, inOnboarding, setLocation])

  const showNav = !inOnboarding

  // Hold the screen until we know where a new student belongs, so the
  // home page never flashes before onboarding.
  if (userId && !inOnboarding && !checkedOnboarding) {
    return (
      <div className="view-loading">
        <span className="spinner" />
      </div>
    )
  }

  return (
    <div className="app-layout">
      {showNav && <CapsuleNavBar />}

      <main className="app-main" id="main-content">
        <Switch>
          {/* Onboarding */}
          <Route path="/onboarding" component={OnboardingView} />

          {/* Settings: /settings and every /settings/... page live inside SettingsRouter
              (profile, time, spending, summary, voice, ai, plan, privacy) */}
          <Route path="/settings/*?" component={SettingsRouter} />

          {/* Old account address remains supported. */}
          <Route path="/account">
            <Redirect to="/settings/profile" replace />
          </Route>

          {/* Pods (order matters: fixed words before :podId) */}
          <Route path="/pods/leaderboard" component={PodsView} />
          <Route path="/pods/new" component={PodsView} />
          <Route path="/pods/join/:code" component={PodsView} />
          <Route path="/pods/:podId" component={PodsView} />
          <Route path="/pods" component={PodsView} />

          {/* Core study tools */}
          <Route path="/notes" component={NotesView} />
          <Route path="/research" component={ResearchView} />
          <Route path="/learn" component={ResearchView} />
          <Route path="/focus" component={FocusView} />
          <Route path="/" component={FocusView} />

          {/* Unknown address: go home so the URL and the screen agree */}
          <Route>
            <Redirect to="/" replace />
          </Route>
        </Switch>
      </main>
    </div>
  )
}
