import React, { useState, useEffect } from 'react'
import { Route, Switch, useLocation, Redirect } from 'wouter'
import { useAuth } from './AuthContext'
import { studyApi } from './services/studyApi'
import CapsuleNavBar from './components/CapsuleNavBar'
import ResearchView from './views/ResearchView'
import OnboardingView from './views/OnboardingView'
import SettingsRouter from './views/SettingsRouter'
import CalendarView from './views/CalendarView'
import TasksView from './views/TasksView'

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

          {/* Student planning */}
          <Route path="/calendar" component={CalendarView} />
          <Route path="/tasks" component={TasksView} />
          <Route path="/research" component={ResearchView} />
          <Route path="/learn" component={ResearchView} />
          <Route path="/" component={CalendarView} />

          {/* Removed and unknown pages return to the calendar. */}
          <Route>
            <Redirect to="/calendar" replace />
          </Route>
        </Switch>
      </main>
    </div>
  )
}
