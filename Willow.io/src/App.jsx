import React, { Suspense, useEffect, useState } from 'react'
import { Route, Switch, Redirect, useLocation } from 'wouter'
import { Eye } from 'lucide-react'
import CapsuleNavBar from './components/CapsuleNavBar'
import WorkspaceSidebar from './components/WorkspaceSidebar'
import { notionApi } from './services/api'

const SettingsRouter = React.lazy(() => import('./views/SettingsRouter'))
const ScheduleView = React.lazy(() => import('./views/ScheduleView'))
const HomeView = React.lazy(() => import('./views/HomeView'))
const EncyclopediaView = React.lazy(() => import('./features/encyclopedia/EncyclopediaView'))
const ProjectsView = React.lazy(() => import('./features/projects/ProjectsView'))
const StudyToolsView = React.lazy(() => import('./features/study/StudyToolsView'))
const NotionMeetingNotesView = React.lazy(() => import('./features/notion/NotionMeetingNotesView'))
const NotesView = React.lazy(() => import('./views/NotesView'))
const OnboardingView = React.lazy(() => import('./views/OnboardingView'))
const PersonalDetailsView = React.lazy(() => import('./views/PersonalDetailsView'))

export default function App() {
  const [location, setLocation] = useLocation()
  const [sidebarCollapsed, setSidebarCollapsed] = useState(() => {
    try { return localStorage.getItem('grove_sidebar_collapsed') === '1' } catch { return false }
  })
  const [focusMode, setFocusMode] = useState(false)

  const handleToggleCollapse = () => {
    setSidebarCollapsed((prev) => {
      const next = !prev
      try { localStorage.setItem('grove_sidebar_collapsed', next ? '1' : '0') } catch { /* noop */ }
      return next
    })
  }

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

  const layoutClasses = [
    'app-layout',
    location === '/' ? 'app-layout--home' : '',
    sidebarCollapsed ? 'app-layout--sidebar-collapsed' : '',
    focusMode ? 'app-layout--focus' : '',
  ].filter(Boolean).join(' ')

  return (
    <div className={layoutClasses}>
      <WorkspaceSidebar
        collapsed={sidebarCollapsed}
        onToggleCollapse={handleToggleCollapse}
        focusMode={focusMode}
        onToggleFocusMode={() => setFocusMode((prev) => !prev)}
      />
      <CapsuleNavBar
        focusMode={focusMode}
        onToggleFocusMode={() => setFocusMode((prev) => !prev)}
      />
      {focusMode && (
        <button
          type="button"
          className="focus-mode-bar"
          onClick={() => setFocusMode(false)}
        >
          <Eye size={15} aria-hidden="true" />
          <span>Exit focus mode</span>
        </button>
      )}

      <main className="app-main" id="main-content">
        <Suspense fallback={<div className="view-loading" role="status">Opening Grove.</div>}>
          <Switch>

          {/* Settings */}
          <Route path="/settings/*?" component={SettingsRouter} />
          <Route path="/welcome" component={PersonalDetailsView} />
          <Route path="/onboarding" component={OnboardingView} />
          <Route path="/encyclopedia" component={EncyclopediaView} />
          <Route path="/research"     component={EncyclopediaView} />
          <Route path="/projects"     component={ProjectsView} />
          <Route path="/study"        component={StudyToolsView} />
          <Route path="/pods"><Redirect to="/notion" replace /></Route>
          <Route path="/notion" component={NotionMeetingNotesView} />
          <Route path="/notes"  component={NotesView} />

          {/* Old account address */}
          <Route path="/account">
            <Redirect to="/settings/profile" replace />
          </Route>

          {/* All planner / calendar routes  ScheduleView */}
          <Route path="/planner"  component={ScheduleView} />
          <Route path="/calendar" component={ScheduleView} />
          <Route path="/tasks"    component={ScheduleView} />
          <Route path="/schedule" component={ScheduleView} />
          <Route path="/"         component={HomeView} />

          {/* Unknown pages  calendar */}
          <Route>
            <Redirect to="/" replace />
          </Route>
          </Switch>
        </Suspense>
      </main>
    </div>
  )
}
