import React from 'react'
import { Route, Switch, Redirect, useLocation } from 'wouter'
import CapsuleNavBar from './components/CapsuleNavBar'
import SettingsRouter from './views/SettingsRouter'
import UnifiedPlannerView from './views/UnifiedPlannerView'
import NotesView from './views/NotesView'
import ScheduleView from './views/ScheduleView'

export default function App() {
  const [location] = useLocation()
  const isSchedulePage = location === '/schedule' || location.startsWith('/schedule')

  return (
    <div className="app-layout">
      {!isSchedulePage && <CapsuleNavBar />}

      <main className="app-main" id="main-content">
        <Switch>

          {/* Settings: /settings and every /settings/... page live inside SettingsRouter
              (profile, time, spending, summary, voice, ai, plan, privacy) */}
          <Route path="/settings/*?" component={SettingsRouter} />

          {/* Old account address remains supported. */}
          <Route path="/account">
            <Redirect to="/settings/profile" replace />
          </Route>

          {/* Student planning: Unified Calendar & Tasks */}
          <Route path="/planner" component={UnifiedPlannerView} />
          <Route path="/calendar" component={UnifiedPlannerView} />
          <Route path="/tasks" component={UnifiedPlannerView} />
          <Route path="/schedule" component={ScheduleView} />
          <Route path="/notes" component={NotesView} />
          <Route path="/journal"><Redirect to="/notes" replace /></Route>
          <Route path="/" component={UnifiedPlannerView} />

          {/* Removed and unknown pages return to the calendar. */}
          <Route>
            <Redirect to="/calendar" replace />
          </Route>
        </Switch>
      </main>
    </div>
  )
}
