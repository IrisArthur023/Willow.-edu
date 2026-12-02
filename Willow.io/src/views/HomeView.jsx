import { useEffect, useMemo, useState } from 'react'
import { Link, useLocation } from 'wouter'
import { ArrowUp, Mic, Plus, Search } from 'lucide-react'
import { useAuth } from '../AuthContext'
import { studyApi } from '../services/studyApi'
import { eventDayKey, toDateKey } from '../features/planner/dateTime'
import NewTaskSheet from '../features/tasks/NewTaskSheet'
import './HomeView.css'

function greeting(now) {
  const hour = now.getHours()
  if (hour < 12) return 'Good morning'
  if (hour < 18) return 'Good afternoon'
  return 'Good evening'
}

function eventStartMinutes(event) {
  if (event.start && String(event.start).includes('T')) {
    const date = new Date(event.start)
    if (!Number.isNaN(date.getTime())) return date.getHours() * 60 + date.getMinutes()
  }
  const slot = String(event.timeSlot || '').split('-')[0]
  const match = slot.match(/(\d{1,2})(?::(\d{2}))?\s*(am|pm)?/i)
  if (!match) return null
  let hour = Number(match[1])
  const minute = Number(match[2] || 0)
  const meridiem = match[3]?.toLowerCase()
  if (meridiem === 'pm' && hour < 12) hour += 12
  if (meridiem === 'am' && hour === 12) hour = 0
  return hour * 60 + minute
}

function formatMinutes(minutes) {
  if (minutes == null) return ''
  return new Date(2020, 0, 1, 0, minutes).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
}

function formatEnd(event) {
  if (event.end && String(event.end).includes('T')) {
    const date = new Date(event.end)
    if (!Number.isNaN(date.getTime())) return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
  }
  const parts = String(event.timeSlot || '').split('-')
  if (parts.length > 1) {
    const match = parts[1].trim().match(/(\d{1,2})(?::(\d{2}))?\s*(am|pm)?/i)
    if (match) {
      let hour = Number(match[1])
      const minute = Number(match[2] || 0)
      const meridiem = match[3]?.toLowerCase()
      if (meridiem === 'pm' && hour < 12) hour += 12
      if (meridiem === 'am' && hour === 12) hour = 0
      return formatMinutes(hour * 60 + minute)
    }
  }
  return ''
}

function startsInLabel(startMinutes, nowMinutes) {
  const diff = startMinutes - nowMinutes
  if (diff <= 0) return 'starting now'
  if (diff < 60) return `starts in ${diff} minute${diff === 1 ? '' : 's'}`
  const hours = Math.floor(diff / 60)
  const minutes = diff % 60
  return `starts in ${hours}h${minutes ? ` ${minutes}m` : ''}`
}

function taskDayKey(task) {
  const value = String(task.dueAt || '')
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return value
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? value.slice(0, 10) : toDateKey(date)
}

export default function HomeView() {
  const { user } = useAuth()
  const uid = user?.uid || user?.id
  const [, setLocation] = useLocation()
  const [tasks, setTasks] = useState([])
  const [events, setEvents] = useState([])
  const [sessions, setSessions] = useState([])
  const [sheetOpen, setSheetOpen] = useState(false)
  const [ask, setAsk] = useState('')
  const [updatingTask, setUpdatingTask] = useState(null)
  const now = useMemo(() => new Date(), [])
  const todayKey = toDateKey(now)
  const nowMinutes = now.getHours() * 60 + now.getMinutes()
  const name = user?.displayName?.split(' ')[0] || user?.username || 'there'

  useEffect(() => {
    if (!uid) return
    let active = true
    Promise.all([studyApi.getTasks(uid), studyApi.getEvents(uid), studyApi.getSessions(uid)])
      .then(([nextTasks, nextEvents, nextSessions]) => {
        if (!active) return
        setTasks(nextTasks || [])
        setEvents(nextEvents || [])
        setSessions(nextSessions || [])
      })
      .catch(() => {})
    return () => { active = false }
  }, [uid])

  const todaysEvents = events
    .filter(event => eventDayKey(event) === todayKey)
    .map(event => ({ ...event, startMinutes: eventStartMinutes(event) }))
    .sort((a, b) => (a.startMinutes ?? 24 * 60) - (b.startMinutes ?? 24 * 60))

  const nextIndex = todaysEvents.findIndex(event => event.startMinutes != null && event.startMinutes >= nowMinutes)
  const nextUp = nextIndex === -1 ? todaysEvents[0] : todaysEvents[nextIndex]
  const laterToday = nextIndex === -1 ? todaysEvents.slice(1) : todaysEvents.slice(nextIndex + 1)

  const tomorrow = new Date(now)
  tomorrow.setDate(tomorrow.getDate() + 1)
  const tomorrowKey = toDateKey(tomorrow)
  const openTasks = tasks.filter(task => !['done', 'completed'].includes(String(task.status || '').toLowerCase()))
  const taskGroups = [
    { key: 'overdue', label: 'Overdue', tasks: openTasks.filter(task => taskDayKey(task) && taskDayKey(task) < todayKey) },
    { key: 'today', label: 'Today', tasks: openTasks.filter(task => taskDayKey(task) === todayKey) },
    { key: 'tomorrow', label: 'Tomorrow', tasks: openTasks.filter(task => taskDayKey(task) === tomorrowKey) },
  ]
  const dueTodayCount = taskGroups.find(group => group.key === 'today')?.tasks.length || 0
  const overdueCount = taskGroups.find(group => group.key === 'overdue')?.tasks.length || 0
  const classCount = todaysEvents.filter(event => !event.type || ['class', 'lecture', 'lab'].includes(String(event.type).toLowerCase())).length

  const studiedMinutes = sessions
    .filter(session => String(session.startedAt || '').slice(0, 10) === todayKey)
    .reduce((sum, session) => sum + (Number(session.minutes) || 0), 0)

  function handleAsk(event) {
    event.preventDefault()
    setLocation('/encyclopedia')
  }

  async function toggleTask(task) {
    if (!uid || updatingTask === task.id) return
    const nextStatus = ['done', 'completed'].includes(String(task.status || '').toLowerCase()) ? 'not_started' : 'done'
    setUpdatingTask(task.id)
    setTasks(current => current.map(item => item.id === task.id ? { ...item, status: nextStatus } : item))
    try {
      const updated = await studyApi.updateTask(uid, task.id, { status: nextStatus })
      setTasks(current => current.map(item => item.id === task.id ? updated : item))
    } catch {
      setTasks(current => current.map(item => item.id === task.id ? task : item))
    } finally {
      setUpdatingTask(null)
    }
  }

  return (
    <div className="grove-ui home-agenda">
      <header className="ha-head">
        <h1 className="gu-title ha-greeting">{greeting(now)}, {name}</h1>
        <p className="gu-subtitle ha-date">{now.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })}</p>
      </header>

      <section className="ha-summary" aria-label="Today's overview">
        <p><strong className="ha-summary-number ha-summary-number--green">{dueTodayCount}</strong><span>tasks today</span></p>
        <p><strong className="ha-summary-number ha-summary-number--red">{overdueCount}</strong><span>overdue</span></p>
        <p><strong className="ha-summary-number">{classCount}</strong><span>classes</span></p>
      </section>

      <div className="ha-main">
      <div className="ha-primary">
      <section className="ha-next" aria-label="Next up">
        {nextUp ? (
          <>
            <p className="ha-section-label ha-section-label--accent">Next up</p>
            <h2 className="gu-hand ha-next-title">{nextUp.title || nextUp.name || 'Scheduled event'}</h2>
            <p className="gu-subtitle ha-next-meta">
              {formatMinutes(nextUp.startMinutes)}
              {formatEnd(nextUp) ? ` to ${formatEnd(nextUp)}` : ''}
              {nextUp.startMinutes != null && nextUp.startMinutes >= nowMinutes
                ? `, ${startsInLabel(nextUp.startMinutes, nowMinutes)}`
                : ''}
            </p>
          </>
        ) : (
          <>
            <p className="ha-section-label ha-section-label--accent">Next up</p>
            <h2 className="gu-hand ha-next-title">A quiet day</h2>
            <p className="gu-subtitle ha-next-meta">Nothing scheduled today. Add a task when you're ready.</p>
          </>
        )}
      </section>

      {laterToday.length > 0 && (
        <section className="ha-later" aria-label="Later today">
          <p className="ha-section-label">Later today</p>
          <ul className="ha-list">
            {laterToday.map((event, index) => (
              <li key={event.id || `${event.title}-${index}`} className="ha-list-row">
                <span className="ha-list-time">{formatMinutes(event.startMinutes)}</span>
                <span className="ha-list-title">{event.title || event.name || 'Scheduled event'}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="ha-task-panel" aria-label="Tasks by due date">
        <h2 className="ha-task-heading">Tasks by due date</h2>
        {taskGroups.map(group => (
          <details className="ha-task-group" key={group.key} open={group.key !== 'overdue'}>
            <summary><span>{group.label}</span><span className="ha-group-count">{group.tasks.length}</span></summary>
            {group.tasks.length ? (
              <ul className="ha-task-list">
                {group.tasks.map(task => {
                  const done = ['done', 'completed'].includes(String(task.status || '').toLowerCase())
                  const priority = String(task.priority || 'medium').toLowerCase()
                  return (
                    <li className={`ha-task-row${done ? ' is-done' : ''}`} key={task.id}>
                      <button
                        type="button"
                        className="ha-task-check"
                        onClick={() => toggleTask(task)}
                        disabled={updatingTask === task.id}
                        aria-label={`${done ? 'Mark as not done' : 'Mark complete'}: ${task.title || task.name || 'Task'}`}
                        aria-pressed={done}
                      />
                      <span className="ha-task-title">{task.title || task.name || 'Task'}</span>
                      <span className={`ha-priority ha-priority--${['high', 'medium', 'low'].includes(priority) ? priority : 'medium'}`}>{priority[0].toUpperCase() + priority.slice(1)}</span>
                    </li>
                  )
                })}
              </ul>
            ) : <p className="ha-empty-group">Nothing due {group.key === 'overdue' ? 'overdue' : group.key === 'today' ? 'today' : 'tomorrow'}.</p>}
          </details>
        ))}
      </section>
      </div>

      <aside className="ha-secondary" aria-label="Study progress and actions">
      <div className="ha-studied">
        <p className="ha-studied-text">
          {studiedMinutes > 0
            ? `${studiedMinutes} minute${studiedMinutes === 1 ? '' : 's'} studied today`
            : 'No study time logged today'}
        </p>
        <Link href="/settings" className="ha-pill-link">Log session</Link>
      </div>

      <button type="button" className="gu-btn gu-btn-primary ha-new-task" onClick={() => setSheetOpen(true)}>
        <Plus size={18} aria-hidden="true" /> New task
      </button>

      <form className="ha-ask" onSubmit={handleAsk} role="search">
        <label className="gu-visually-hidden" htmlFor="ha-ask-input">Ask Willow or explore a study topic</label>
        <Search size={17} aria-hidden="true" className="ha-ask-icon" />
        <input
          id="ha-ask-input"
          className="ha-ask-input"
          value={ask}
          onChange={event => setAsk(event.target.value)}
          placeholder="Ask Willow or explore a study topic"
          maxLength={160}
        />
        <span className="ha-ask-mic" aria-hidden="true"><Mic size={16} /></span>
        <button type="submit" className="ha-ask-send" aria-label="Search">
          <ArrowUp size={18} aria-hidden="true" />
        </button>
      </form>
      </aside>
      </div>

      <NewTaskSheet
        open={sheetOpen}
        onClose={() => setSheetOpen(false)}
        uid={uid}
        date={now}
        onCreated={task => setTasks(prev => [task, ...prev])}
      />
    </div>
  )
}
