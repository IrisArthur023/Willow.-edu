import React, { Suspense } from 'react'
import { Route, Switch, Redirect, useLocation } from 'wouter'
import CapsuleNavBar from './components/CapsuleNavBar'

const SettingsRouter = React.lazy(() => import('./views/SettingsRouter'))
const ScheduleView = React.lazy(() => import('./views/ScheduleView'))
const HomeView = React.lazy(() => import('./views/HomeView'))
const EncyclopediaView = React.lazy(() => import('./features/encyclopedia/EncyclopediaView'))
const StudyToolsView = React.lazy(() => import('./features/study/StudyToolsView'))
const PodsView = React.lazy(() => import('./features/pods/PodsView'))
const OnboardingView = React.lazy(() => import('./views/OnboardingView'))
const PersonalDetailsView = React.lazy(() => import('./views/PersonalDetailsView'))

const CALENDAR_ROUTE = /^\/(calendar|planner|tasks|schedule)(\/|$)/

export default function App() {
  const [location] = useLocation()
  const isCalendar = CALENDAR_ROUTE.test(location)

  return (
    <div className="app-layout">
      {!isCalendar && <CapsuleNavBar />}

      <main className="app-main" id="main-content">
        <Suspense fallback={<div className="view-loading" role="status">Opening Grove…</div>}>
          <Switch>

          {/* Settings */}
          <Route path="/settings/*?" component={SettingsRouter} />
          <Route path="/welcome" component={PersonalDetailsView} />
          <Route path="/onboarding" component={OnboardingView} />
          <Route path="/encyclopedia" component={EncyclopediaView} />
          <Route path="/study" component={StudyToolsView} />
          <Route path="/pods" component={PodsView} />

          {/* Old account address */}
          <Route path="/account">
            <Redirect to="/settings/profile" replace />
          </Route>

          {/* All planner / calendar routes → ScheduleView */}
          <Route path="/planner"  component={ScheduleView} />
          <Route path="/calendar" component={ScheduleView} />
          <Route path="/tasks"    component={ScheduleView} />
          <Route path="/schedule" component={ScheduleView} />
          <Route path="/"         component={HomeView} />

          {/* Unknown pages → calendar */}
          <Route>
            <Redirect to="/" replace />
          </Route>
          </Switch>
        </Suspense>
      </main>
    </div>
  )
}
