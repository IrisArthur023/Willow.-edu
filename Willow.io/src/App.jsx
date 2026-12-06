import React, { Suspense, useEffect } from 'react'
import { Route, Switch, Redirect, useLocation } from 'wouter'
import CapsuleNavBar from './components/CapsuleNavBar'
import { notionApi } from './services/api'

const SettingsRouter = React.lazy(() => import('./views/SettingsRouter'))
const ScheduleView = React.lazy(() => import('./views/ScheduleView'))
const HomeView = React.lazy(() => import('./views/HomeView'))
const EncyclopediaView = React.lazy(() => import('./features/encyclopedia/EncyclopediaView'))
const StudyToolsView = React.lazy(() => import('./features/study/StudyToolsView'))
const PodsView = React.lazy(() => import('./features/pods/PodsView'))
const NotionMeetingNotesView = React.lazy(() => import('./features/notion/NotionMeetingNotesView'))
const NotesView = React.lazy(() => import('./views/NotesView'))
const OnboardingView = React.lazy(() => import('./views/OnboardingView'))
const PersonalDetailsView = React.lazy(() => import('./views/PersonalDetailsView'))

const CALENDAR_ROUTE = /^\/(calendar|planner|tasks|schedule|notes)(\/|$)/

export default function App() {
  const [location, setLocation] = useLocation()
  const isCalendar = CALENDAR_ROUTE.test(location)

  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    const state = params.get('state')
    const code = params.get('code')
    const oauthError = params.get('error')
    if (!state || (!code && !oauthError)) return undefined

    let active = true
    notionApi.completeCallback({ code: code || '', state, error: oauthError || '' })
      .then(result => {
        if (!active) return
        const target = result?.returnPath || '/notion'
        const status = result?.status || 'connected'
        const suffix = result?.reason ? `&notionError=${encodeURIComponent(result.reason)}` : ''
        setLocation(`${target}?notion=${encodeURIComponent(status)}${suffix}`, { replace: true })
      })
      .catch(err => {
        if (!active) return
        const reason = err?.details?.reason || err?.code || 'callback_failed'
        setLocation(`/notion?notion=error&notionError=${encodeURIComponent(reason)}`, { replace: true })
      })
    return () => { active = false }
  }, [setLocation])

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
          <Route path="/notion" component={NotionMeetingNotesView} />
          <Route path="/notes"  component={NotesView} />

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
