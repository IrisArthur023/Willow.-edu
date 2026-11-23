import React, { useState, useEffect, useMemo } from 'react'
import { Link } from 'wouter'
import { useAuth } from '../AuthContext'
import { studyApi } from '../services/studyApi'
import './UnifiedPlannerView.css'

// ── Pure SVG Icons ──
const IconSearch = ({ size = 14 }) => (
  <svg viewBox="0 0 24 24" width={size} height={size} stroke="currentColor" strokeWidth="2" fill="none" strokeLinecap="round" strokeLinejoin="round">
    <circle cx="11" cy="11" r="8" /><line x1="21" y1="21" x2="16.65" y2="16.65" />
  </svg>
)
const IconPlus = ({ size = 13 }) => (
  <svg viewBox="0 0 24 24" width={size} height={size} stroke="currentColor" strokeWidth="2" fill="none" strokeLinecap="round" strokeLinejoin="round">
    <line x1="12" y1="5" x2="12" y2="19" /><line x1="5" y1="12" x2="19" y2="12" />
  </svg>
)
const IconCheck = ({ size = 11 }) => (
  <svg viewBox="0 0 24 24" width={size} height={size} stroke="currentColor" strokeWidth="2.5" fill="none" strokeLinecap="round" strokeLinejoin="round">
    <polyline points="20 6 9 17 4 12" />
  </svg>
)
const IconTrash = ({ size = 12 }) => (
  <svg viewBox="0 0 24 24" width={size} height={size} stroke="currentColor" strokeWidth="2" fill="none" strokeLinecap="round" strokeLinejoin="round">
    <polyline points="3 6 5 6 21 6" />
    <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
  </svg>
)
const IconClose = ({ size = 16 }) => (
  <svg viewBox="0 0 24 24" width={size} height={size} stroke="currentColor" strokeWidth="2" fill="none" strokeLinecap="round" strokeLinejoin="round">
    <line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" />
  </svg>
)
const IconSparkles = ({ size = 13 }) => (
  <svg viewBox="0 0 24 24" width={size} height={size} stroke="currentColor" strokeWidth="2" fill="none" strokeLinecap="round" strokeLinejoin="round">
    <path d="m12 3-1.9 5.8a2 2 0 0 1-1.3 1.3L3 12l5.8 1.9a2 2 0 0 1 1.3 1.3L12 21l1.9-5.8a2 2 0 0 1 1.3-1.3L21 12l-5.8-1.9a2 2 0 0 1-1.3-1.3Z" />
  </svg>
)
const IconFolder = ({ size = 14 }) => (
  <svg viewBox="0 0 24 24" width={size} height={size} stroke="currentColor" strokeWidth="2" fill="none" strokeLinecap="round" strokeLinejoin="round">
    <path d="M4 20h16a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.93a2 2 0 0 1-1.66-.9l-.82-1.2A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13c0 1.1.9 2 2 2Z" />
  </svg>
)
const IconAlert = ({ size = 13 }) => (
  <svg viewBox="0 0 24 24" width={size} height={size} stroke="currentColor" strokeWidth="2" fill="none" strokeLinecap="round" strokeLinejoin="round">
    <path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z" />
    <line x1="12" y1="9" x2="12" y2="13" /><line x1="12" y1="17" x2="12.01" y2="17" />
  </svg>
)
const IconBookmark = ({ size = 13 }) => (
  <svg viewBox="0 0 24 24" width={size} height={size} stroke="currentColor" strokeWidth="2" fill="none" strokeLinecap="round" strokeLinejoin="round">
    <path d="m19 21-7-4-7 4V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v16z" />
  </svg>
)
const IconCheckCircle = ({ size = 13 }) => (
  <svg viewBox="0 0 24 24" width={size} height={size} stroke="currentColor" strokeWidth="2" fill="none" strokeLinecap="round" strokeLinejoin="round">
    <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" /><polyline points="22 4 12 14.01 9 11.01" />
  </svg>
)
const IconBarChart = ({ size = 14 }) => (
  <svg viewBox="0 0 24 24" width={size} height={size} stroke="currentColor" strokeWidth="2" fill="none" strokeLinecap="round" strokeLinejoin="round">
    <line x1="18" y1="20" x2="18" y2="10" /><line x1="12" y1="20" x2="12" y2="4" /><line x1="6" y1="20" x2="6" y2="14" />
  </svg>
)
const IconFlame = ({ size = 13 }) => (
  <svg viewBox="0 0 24 24" width={size} height={size} stroke="currentColor" strokeWidth="2" fill="none" strokeLinecap="round" strokeLinejoin="round">
    <path d="M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.072-2.143-.224-4.054 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.153.433-2.294 1-3a2.5 2.5 0 0 0 2.5 2.5z" />
  </svg>
)
const IconCalendar = ({ size = 13 }) => (
  <svg viewBox="0 0 24 24" width={size} height={size} stroke="currentColor" strokeWidth="2" fill="none" strokeLinecap="round" strokeLinejoin="round">
    <rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
    <line x1="16" y1="2" x2="16" y2="6" /><line x1="8" y1="2" x2="8" y2="6" /><line x1="3" y1="10" x2="21" y2="10" />
  </svg>
)
const IconTarget = ({ size = 13 }) => (
  <svg viewBox="0 0 24 24" width={size} height={size} stroke="currentColor" strokeWidth="2" fill="none" strokeLinecap="round" strokeLinejoin="round">
    <circle cx="12" cy="12" r="10" /><circle cx="12" cy="12" r="6" /><circle cx="12" cy="12" r="2" />
  </svg>
)

// ── Helpers ──
const pad = (v) => String(v).padStart(2, '0')
const toDayKey = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`

const formatTimestamp = (isoStr) => {
  if (!isoStr) return ''
  try {
    const d = new Date(isoStr)
    if (isNaN(d.getTime())) return isoStr
    return d.toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })
  } catch { return isoStr }
}

// ── Static motivational quotes ──
const QUOTES = [
  { text: "The future depends on what you do today. Make it count.", attr: "— Unknown" },
  { text: "Success is the sum of small efforts repeated day in and day out.", attr: "— Robert Collier" },
  { text: "Don't watch the clock; do what it does. Keep going.", attr: "— Sam Levenson" },
  { text: "Strive for progress, not perfection.", attr: "— Unknown" },
  { text: "A little progress each day adds up to big results.", attr: "— Satya Nani" },
]

// ── Mini Calendar Component ──
function MiniCalendar({ selectedDate, onSelectDate, tasks, events }) {
  const [viewDate, setViewDate] = useState(new Date())

  const year = viewDate.getFullYear()
  const month = viewDate.getMonth()

  const monthLabel = viewDate.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })
  const today = new Date()
  const todayKey = toDayKey(today)

  // Build calendar grid
  const firstDay = new Date(year, month, 1)
  const lastDay = new Date(year, month + 1, 0)
  // Start grid on Sunday
  const startOffset = firstDay.getDay()
  const totalCells = Math.ceil((startOffset + lastDay.getDate()) / 7) * 7

  const days = []
  for (let i = 0; i < totalCells; i++) {
    const date = new Date(year, month, i - startOffset + 1)
    const key = toDayKey(date)
    const isCurrentMonth = date.getMonth() === month
    const isToday = key === todayKey
    const isSelected = key === selectedDate
    const hasActivity =
      tasks.some(t => t.dueAt && t.dueAt.startsWith(key)) ||
      events.some(e => {
        if (e.date && e.date === key) return true
        if (e.start) {
          try {
            if (e.start.startsWith(key) || toDayKey(new Date(e.start)) === key) return true
          } catch {}
        }
        return false
      })
    days.push({ date, key, isCurrentMonth, isToday, isSelected, hasActivity })
  }

  const WEEKDAYS = ['S', 'M', 'T', 'W', 'T', 'F', 'S']

  return (
    <div className="mini-calendar-card">
      <div className="mini-calendar-header">
        <span className="mini-calendar-title">{monthLabel}</span>
        <div className="mini-cal-nav">
          <button
            className="mini-cal-nav-btn"
            onClick={() => setViewDate(new Date(year, month - 1, 1))}
            title="Previous month"
          >‹</button>
          <button
            className="mini-cal-nav-btn"
            onClick={() => setViewDate(new Date(year, month + 1, 1))}
            title="Next month"
          >›</button>
        </div>
      </div>

      <div className="mini-calendar-grid">
        <div className="mini-cal-weekdays">
          {WEEKDAYS.map((d, i) => (
            <span key={i} className="mini-cal-weekday">{d}</span>
          ))}
        </div>
        <div className="mini-cal-days">
          {days.map(({ date, key, isCurrentMonth, isToday, isSelected, hasActivity }) => (
            <span
              key={key}
              className={[
                'mini-cal-day',
                isToday ? 'today' : '',
                isSelected ? 'selected' : '',
                hasActivity && !isToday ? 'has-activity' : '',
                !isCurrentMonth ? 'other-month' : '',
              ].filter(Boolean).join(' ')}
              onClick={() => onSelectDate(isSelected ? null : key)}
              style={{ position: 'relative' }}
              title={key}
            >
              {date.getDate()}
            </span>
          ))}
        </div>
      </div>
    </div>
  )
}

export default function UnifiedPlannerView() {
  const { user } = useAuth()
  const uid = user?.uid || user?.id

  // Data states
  const [tasks, setTasks] = useState([])
  const [events, setEvents] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  // Filters
  const [taskFilter, setTaskFilter] = useState('all')
  const [selectedDate, setSelectedDate] = useState(null)

  // Real-time clock
  const [currentTime, setCurrentTime] = useState(new Date())

  // Quick add
  const [quickTaskText, setQuickTaskText] = useState('')
  const [quickTaskOpen, setQuickTaskOpen] = useState(false)

  // Quick add schedule event
  const [quickEventOpen, setQuickEventOpen] = useState(false)
  const [quickEventData, setQuickEventData] = useState({
    title: '',
    date: toDayKey(new Date()),
    timeSlot: '9:00 AM - 10:00 AM',
    type: 'class'
  })

  // Calendar sync status
  const [calendarConnected, setCalendarConnected] = useState(false)
  const [calSyncing, setCalSyncing] = useState(false)

  // Quote of the day (stable per session)
  const quoteOfDay = useMemo(() => {
    const idx = new Date().getDate() % QUOTES.length
    return QUOTES[idx]
  }, [])

  // Study goals (local state — static structure to mimic the reference image)
  const [studyGoals, setStudyGoals] = useState([
    { id: 'g1', text: 'Maintain 90% average', done: false },
    { id: 'g2', text: 'Finish all assignments on time', done: false },
    { id: 'g3', text: 'Study 2 hours every day', done: false },
    { id: 'g4', text: 'Review notes before each class', done: false },
  ])

  // Clock tick
  useEffect(() => {
    const timer = setInterval(() => setCurrentTime(new Date()), 1000)
    return () => clearInterval(timer)
  }, [])

  // Check URL params for ?calendar=connected
  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    if (params.get('calendar') === 'connected') {
      setCalendarConnected(true)
      window.history.replaceState({}, '', window.location.pathname)
    }
  }, [])

  // Fetch real tasks, events, and calendar status
  useEffect(() => {
    if (!uid) { setLoading(false); return }
    let active = true
    Promise.all([
      studyApi.getTasks(uid),
      studyApi.getEvents(uid),
      studyApi.getCalendarConnection(uid),
    ])
      .then(([fetchedTasks, fetchedEvents, calConn]) => {
        if (!active) return
        setTasks(fetchedTasks || [])
        setEvents(fetchedEvents || [])
        setCalendarConnected(Boolean(calConn?.connected))
      })
      .catch(() => {
        if (active) setError('Could not load online items. Offline cache active.')
      })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [uid])

  // ── Heatmap Data ──
  const { heatmapCols, monthHeaders, totalActivitiesCount, streakDays } = useMemo(() => {
    const today = new Date()
    const numWeeks = 28
    const dayMs = 24 * 60 * 60 * 1000
    const start = new Date(today.getTime() - (numWeeks - 1) * 7 * dayMs)
    const mondayOffset = (start.getDay() + 6) % 7
    start.setDate(start.getDate() - mondayOffset)

    const cols = []
    const mHeaders = []
    let lastMonth = -1
    let totalActs = 0

    for (let c = 0; c < numWeeks; c++) {
      const colDays = []
      const colStartDate = new Date(start.getTime() + c * 7 * dayMs)
      const currentMonthIndex = colStartDate.getMonth()

      if (currentMonthIndex !== lastMonth) {
        mHeaders.push({ colIndex: c, label: colStartDate.toLocaleDateString(undefined, { month: 'short' }) })
        lastMonth = currentMonthIndex
      }

      for (let r = 0; r < 7; r++) {
        const d = new Date(start.getTime() + (c * 7 + r) * dayMs)
        const key = toDayKey(d)
        const isFuture = d > today

        const evCount = events.filter(e => {
          if (e.start && toDayKey(new Date(e.start)) === key) return true
          const dayName = d.toLocaleDateString(undefined, { weekday: 'long' })
          return e.day === dayName
        }).length

        const taskCount = tasks.filter(t => {
          if (t.status === 'done' && (t.completedAt || t.updatedAt) && toDayKey(new Date(t.completedAt || t.updatedAt)) === key) return true
          return t.dueAt && t.dueAt.startsWith(key)
        }).length

        const total = isFuture ? 0 : evCount + taskCount
        totalActs += total
        let level = 0
        if (total > 0) level = 1
        if (total >= 2) level = 2
        if (total >= 4) level = 3
        if (total >= 6) level = 4

        colDays.push({ date: d, key, count: total, level, isFuture })
      }
      cols.push(colDays)
    }

    let streak = 0
    let checkDate = new Date(today)
    for (let dayOffset = 0; dayOffset < 365; dayOffset++) {
      const k = toDayKey(checkDate)
      const dayHasActivity =
        events.some(e => (e.start && toDayKey(new Date(e.start)) === k) || e.day === checkDate.toLocaleDateString(undefined, { weekday: 'long' })) ||
        tasks.some(t => (t.dueAt && t.dueAt.startsWith(k)) || (t.status === 'done' && (t.completedAt || t.updatedAt) && toDayKey(new Date(t.completedAt || t.updatedAt)) === k))
      if (dayHasActivity) { streak++; checkDate.setDate(checkDate.getDate() - 1) }
      else if (dayOffset === 0) { checkDate.setDate(checkDate.getDate() - 1) }
      else { break }
    }

    return { heatmapCols: cols, monthHeaders: mHeaders, totalActivitiesCount: totalActs, streakDays: streak }
  }, [events, tasks])

  // ── Task helpers ──
  const isTaskOverdue = (t, now = currentTime) => {
    if (t.status === 'done') {
      const overdueTime = t.overdueAt
        ? new Date(t.overdueAt)
        : (t.completedAt ? new Date(new Date(t.completedAt).getTime() + 24 * 60 * 60 * 1000) : null)
      return Boolean(overdueTime && overdueTime < now)
    }
    const today = toDayKey(now)
    return Boolean(t.dueAt && t.dueAt < today)
  }

  const filteredTasks = useMemo(() => {
    let list = tasks
    if (selectedDate) {
      list = list.filter(t => (t.dueAt && t.dueAt.startsWith(selectedDate)) || ((t.completedAt || t.updatedAt) && toDayKey(new Date(t.completedAt || t.updatedAt)) === selectedDate))
    }
    if (taskFilter === 'overdue') return list.filter(t => isTaskOverdue(t, currentTime))
    if (taskFilter === 'today') {
      const today = toDayKey(new Date())
      return list.filter(t => (t.dueAt && t.dueAt.startsWith(today)) || (t.completedAt && toDayKey(new Date(t.completedAt)) === today))
    }
    return list
  }, [tasks, selectedDate, taskFilter, currentTime])

  const regularTasks = useMemo(() => filteredTasks.filter(t => !t.effortEstimate || t.effortEstimate <= 60), [filteredTasks])
  const assignmentTasks = useMemo(() => filteredTasks.filter(t => t.effortEstimate && t.effortEstimate > 60), [filteredTasks])

  const displayedEvents = useMemo(() => {
    let list = [...events]
    if (selectedDate) {
      list = list.filter(e => {
        if (e.date && e.date === selectedDate) return true
        if (e.start) {
          try {
            if (e.start.startsWith(selectedDate) || toDayKey(new Date(e.start)) === selectedDate) return true
          } catch {}
        }
        return false
      })
    }
    return list.sort((a, b) => {
      const aDate = a.start || a.date || ''
      const bDate = b.start || b.date || ''
      return aDate.localeCompare(bDate)
    })
  }, [events, selectedDate])

  const totalCount = tasks.length
  const doneCount = tasks.filter(t => t.status === 'done').length
  const progressPercent = totalCount > 0 ? Math.round((doneCount / totalCount) * 100) : 100
  const overdueCount = tasks.filter(t => isTaskOverdue(t, currentTime)).length

  // ── Actions ──
  async function toggleTask(task) {
    const isNowDone = task.status !== 'done'
    const nextStatus = isNowDone ? 'done' : 'not_started'
    const now = new Date()
    const patch = {
      status: nextStatus,
      completedAt: isNowDone ? now.toISOString() : null,
      overdueAt: isNowDone ? new Date(now.getTime() + 24 * 60 * 60 * 1000).toISOString() : null,
    }
    try {
      const updated = await studyApi.updateTask(uid, task.id, patch)
      setTasks(prev => prev.map(t => t.id === task.id ? { ...t, ...updated, ...patch } : t))
    } catch {
      setTasks(prev => prev.map(t => t.id === task.id ? { ...t, ...patch, status: nextStatus } : t))
    }
  }

  async function deleteTask(taskId) {
    try { await studyApi.deleteTask(uid, taskId) } catch { }
    setTasks(prev => prev.filter(t => t.id !== taskId))
  }

  async function handleQuickAdd(e) {
    e.preventDefault()
    if (!quickTaskText.trim()) return
    const now = new Date().toISOString()
    const payload = { title: quickTaskText.trim(), priority: 'medium', dueAt: toDayKey(new Date()), status: 'not_started', courseId: null, createdAt: now, completedAt: null, overdueAt: null }
    try {
      const created = await studyApi.createTask(uid, payload)
      setTasks(prev => [...prev, created])
    } catch {
      setTasks(prev => [...prev, { ...payload, id: `task_${Date.now()}` }])
    }
    setQuickTaskText('')
    setQuickTaskOpen(false)
  }

  async function handleConnectGCal() {
    if (!uid) return
    try {
      await studyApi.connectCalendar(uid)
    } catch (err) {
      setError(err.message || 'Unable to connect Google Calendar')
    }
  }

  async function handleSyncGCal() {
    if (!uid) return
    setCalSyncing(true)
    try {
      const refreshed = await studyApi.syncGoogleCalendar(uid)
      setEvents(refreshed || [])
    } catch {
      // offline fallback
    } finally {
      setCalSyncing(false)
    }
  }

  async function handleQuickAddEvent(e) {
    e.preventDefault()
    if (!quickEventData.title.trim()) return
    const parts = (quickEventData.timeSlot || '').split('-').map(s => s.trim())
    const parseTime = (t) => {
      const match = (t || '').match(/^(\d+):(\d+)\s*(AM|PM)$/i)
      if (!match) return { hours: 10, minutes: 0 }
      let h = parseInt(match[1], 10)
      const m = parseInt(match[2], 10)
      const isPM = match[3].toUpperCase() === 'PM'
      if (isPM && h !== 12) h += 12
      if (!isPM && h === 12) h = 0
      return { hours: h, minutes: m }
    }
    const startT = parseTime(parts[0])
    const endT = parts[1] ? parseTime(parts[1]) : { hours: (startT.hours + 1) % 24, minutes: startT.minutes }
    const start = `${quickEventData.date}T${pad(startT.hours)}:${pad(startT.minutes)}:00.000Z`
    const end = `${quickEventData.date}T${pad(endT.hours)}:${pad(endT.minutes)}:00.000Z`
    let dayName = 'Monday'
    try {
      dayName = new Date(quickEventData.date).toLocaleDateString(undefined, { weekday: 'long' })
    } catch {}

    const payload = {
      title: quickEventData.title.trim(),
      date: quickEventData.date,
      day: dayName,
      timeSlot: quickEventData.timeSlot,
      type: quickEventData.type || 'class',
      start,
      end,
      source: 'manual',
    }

    try {
      const created = await studyApi.createEvent(uid, payload)
      setEvents(prev => [...prev, created])
    } catch {
      setEvents(prev => [...prev, { ...payload, id: `evt_${Date.now()}` }])
    }
    setQuickEventData({
      title: '',
      date: toDayKey(new Date()),
      timeSlot: '9:00 AM - 10:00 AM',
      type: 'class'
    })
    setQuickEventOpen(false)
  }

  function toggleGoal(id) {
    setStudyGoals(prev => prev.map(g => g.id === id ? { ...g, done: !g.done } : g))
  }

  // ── Clock values ──
  const hours12 = currentTime.getHours() % 12 || 12
  const minutes = currentTime.getMinutes()
  const isAM = currentTime.getHours() < 12
  const weekdayLabel = currentTime.toLocaleDateString(undefined, { weekday: 'long' }).toUpperCase()
  const dateLabel = currentTime.toLocaleDateString(undefined, { month: 'long', day: 'numeric', year: 'numeric' })

  const greeting = currentTime.getHours() < 12 ? 'Good Morning' : currentTime.getHours() < 17 ? 'Good Afternoon' : 'Good Evening'
  const displayName = user?.username || user?.displayName || 'Student'


  // ── Upcoming deadlines from tasks ──
  const upcomingDeadlines = useMemo(() => {
    const today = toDayKey(new Date())
    return tasks
      .filter(t => t.dueAt && t.status !== 'done')
      .sort((a, b) => (a.dueAt || '').localeCompare(b.dueAt || ''))
      .slice(0, 5)
      .map(t => ({
        ...t,
        isOverdue: t.dueAt < today,
      }))
  }, [tasks])

  return (
    <div className="academics-workspace" role="main" aria-label="Planner Dashboard">

      {/* ── Header ── */}
      <header className="academics-header">
        <svg className="w-mark" xmlns="http://www.w3.org/2000/svg" viewBox="124 190 490 356" aria-label="Willow">
          <defs>
            <path id="slab-a2" d="M188 210 L331 407 C340 420 344 436 340 452 C338 459 335 465 331 470 L301 520 Q298 526 294 520 L160 326 C150 312 144 298 146 282 C148 268 154 258 162 248 Z" />
          </defs>
          <g fill="currentColor">
            <use href="#slab-a2" /><use href="#slab-a2" x="169" />
            <path d="M546 210 L585 262 C594 274 594 296 585 308 L548 365 Q546 368 544 365 L506 310 C497 297 497 275 507 262 Z" />
          </g>
        </svg>

        <div className="academics-title-row">
          <div className="academics-nav-crumb" onClick={() => setSelectedDate(null)}>
            <span>Student Planner</span>
            <IconSearch size={13} />
            {selectedDate && (
              <span style={{ color: 'var(--da-amber)' }}>
                / {selectedDate} · <span style={{ cursor: 'pointer' }}>clear ✕</span>
              </span>
            )}
          </div>
          {error && <span style={{ fontSize: '0.68rem', color: 'var(--da-rose)' }}>{error}</span>}
        </div>
      </header>


      {/* ── Three-Column Body ── */}
      <div className="academics-body">

        {/* ═══════════════════════════════════════════════════════════
            LEFT COLUMN — Mini Calendar + Deadlines + Shortcuts
            ═══════════════════════════════════════════════════════════ */}
        <aside className="academics-left-col">


          {/* Mini Calendar */}
          <MiniCalendar
            selectedDate={selectedDate}
            onSelectDate={setSelectedDate}
            tasks={tasks}
            events={events}
          />

          {/* Upcoming Deadlines */}
          <div className="upcoming-deadlines-card">
            <div className="left-section-title">
              <IconCalendar size={11} />
              Upcoming Deadlines
            </div>

            {upcomingDeadlines.length === 0 ? (
              <p style={{ fontSize: '0.7rem', color: 'var(--da-dim)', fontStyle: 'italic' }}>
                No upcoming deadlines
              </p>
            ) : (
              upcomingDeadlines.map(t => (
                <div key={t.id} className={`deadline-item ${t.isOverdue ? 'deadline-overdue' : ''}`}>
                  <div className="deadline-icon">📄</div>
                  <div className="deadline-info">
                    <span className="deadline-title" title={t.title}>{t.title}</span>
                    <span className="deadline-date">
                      {t.isOverdue ? '⚠️ ' : ''}{t.dueAt || 'No date'}
                    </span>
                  </div>
                </div>
              ))
            )}

            <button className="add-deadline-btn" onClick={() => setQuickTaskOpen(true)}>
              <IconPlus size={11} /> New
            </button>
          </div>

          {/* Journal & Schedule Shortcuts */}
          <div className="daily-journal-section">
            <div className="journal-heading">Daily Shortcuts</div>
            <Link href="/journal" className="start-day-btn" style={{ display: 'inline-flex', alignItems: 'center', gap: 6, textDecoration: 'none' }}>
              <IconBookmark size={12} /><span>Open Journal</span>
            </Link>
            <Link href="/schedule" className="start-day-btn" style={{ display: 'inline-flex', alignItems: 'center', gap: 6, textDecoration: 'none' }}>
              <IconFolder size={12} /><span>Open Schedule</span>
            </Link>
          </div>

          {/* Notification Center */}
          <div className="notion-sub-card">
            <div className="notion-sub-card-header">
              <IconSparkles size={11} /><span>Overview</span>
            </div>
            <div className="notion-stat-line" style={{ color: overdueCount > 0 ? 'var(--da-rose)' : 'var(--da-muted)' }}>
              {overdueCount > 0 ? <><IconAlert size={12} /><span>{overdueCount} overdue</span></> : <><IconCheckCircle size={12} /><span>All on track</span></>}
            </div>
            <div className="notion-stat-line">
              <IconCheck size={11} style={{ color: 'var(--da-green)' }} />
              <span>{totalCount === 0 ? 'No tasks yet' : doneCount === totalCount ? 'All done!' : `${totalCount - doneCount} remaining`}</span>
            </div>
            <div className="notion-stat-line">
              <IconBookmark size={11} style={{ color: 'var(--da-amber)' }} />
              <span>{events.length} schedule block{events.length !== 1 ? 's' : ''}</span>
            </div>
            <div className="notion-progress-bar-wrap">
              <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--da-muted)', fontSize: '0.65rem' }}>
                <span>Weekly Progress</span><span>{progressPercent}%</span>
              </div>
              <div className="notion-progress-bar">
                <div className="notion-progress-fill" style={{ width: `${progressPercent}%` }} />
              </div>
            </div>
          </div>

        </aside>

        {/* ═══════════════════════════════════════════════════════════
            CENTER MAIN COLUMN — Tasks + Schedule + Heatmap
            ═══════════════════════════════════════════════════════════ */}
        <main className="academics-main-col">

          {/* ── TODAY'S TASKS ── */}
          <section aria-label="Today's Tasks">
              <div className="tasks-section-wrap">
                <div className="tasks-section-header">
                  <span className="tasks-section-title">Today's Tasks</span>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <div className="task-view-tabs">
                      <button className={`task-view-tab ${taskFilter === 'all' ? 'active' : ''}`} onClick={() => setTaskFilter('all')}>All Tasks</button>
                      <button className={`task-view-tab ${taskFilter === 'today' ? 'active' : ''}`} onClick={() => setTaskFilter('today')}>Today</button>
                      <button className={`task-view-tab ${taskFilter === 'overdue' ? 'active' : ''}`} onClick={() => setTaskFilter('overdue')}>
                        Overdue{overdueCount > 0 ? ` (${overdueCount})` : ''}
                      </button>
                    </div>
                  </div>
                </div>

                {/* Capture Inbox */}
                <div className="capture-inbox-banner" onClick={() => setQuickTaskOpen(!quickTaskOpen)}>
                  <IconFolder size={13} />
                  <span>Capture Inbox</span>
                  <span style={{ marginLeft: 'auto', fontSize: '0.67rem' }}>
                    {quickTaskOpen ? 'Close' : '+ Quick add task'}
                  </span>
                </div>

                {quickTaskOpen && (
                  <form onSubmit={handleQuickAdd} style={{ display: 'flex', gap: 8 }}>
                    <input
                      autoFocus
                      placeholder="Type a new task and press Enter..."
                      value={quickTaskText}
                      onChange={e => setQuickTaskText(e.target.value)}
                      style={{
                        flex: 1,
                        background: 'var(--da-inset)',
                        border: '1px solid var(--da-border-light)',
                        borderRadius: 6,
                        padding: '8px 12px',
                        color: 'var(--da-text-bright)',
                        fontSize: '0.78rem',
                        outline: 'none',
                      }}
                    />
                    <button type="submit" className="start-day-btn" style={{ width: 'auto' }}>Save</button>
                  </form>
                )}

                {/* Task Table */}
                <div className="task-workspace-block">
                  <div className="notion-task-table">
                    {/* Header Row */}
                    <div className="task-table-header-row">
                      <span></span>
                      <span>Task</span>
                      <span>Subject</span>
                      <span>Priority</span>
                      <span>Due Date</span>
                      <span></span>
                    </div>

                    {regularTasks.length === 0 ? (
                      <div style={{ padding: '20px 16px', textAlign: 'center', color: 'var(--da-dim)', fontSize: '0.74rem' }}>
                        {selectedDate ? `No tasks for ${selectedDate}.` : 'No tasks yet. Use "+ Quick add task" to get started.'}
                      </div>
                    ) : (
                      regularTasks.map(t => {
                        const isDone = t.status === 'done'
                        const completedDate = t.completedAt || (isDone ? t.updatedAt || t.createdAt : null)
                        const overdueDate = t.overdueAt || (completedDate ? new Date(new Date(completedDate).getTime() + 24 * 60 * 60 * 1000).toISOString() : null)
                        const isOverdue = isTaskOverdue(t, currentTime)
                        const priorityClass = t.priority === 'high' ? 'pill-high' : t.priority === 'low' ? 'pill-low' : 'pill-medium'
                        const priorityLabel = t.priority === 'high' ? 'High' : t.priority === 'low' ? 'Low' : 'Medium'

                        return (
                          <div key={t.id} className="notion-task-row">
                            <button
                              className={`notion-check-btn ${isDone ? 'checked' : ''}`}
                              onClick={() => toggleTask(t)}
                              title={isDone ? 'Mark incomplete' : 'Mark complete'}
                            >
                              <IconCheck size={10} />
                            </button>

                            <span className={`notion-task-title ${isDone ? 'done' : ''}`} title={t.title}>
                              {t.title}
                            </span>

                            <span className="notion-pill pill-subject">
                              {t.courseId ? t.courseId.slice(0, 8) : 'General'}
                            </span>

                            <span className={`notion-pill ${priorityClass}`}>
                              {priorityLabel}
                            </span>

                            <div className="notion-task-date">
                              {isDone ? (
                                <>
                                  <div className="task-timestamp-completed">
                                    <IconCheck size={9} /><span>Done: {formatTimestamp(completedDate)}</span>
                                  </div>
                                  <div className={`task-timestamp-overdue ${isOverdue ? 'is-overdue' : 'is-pending'}`}>
                                    <IconAlert size={9} /><span>{isOverdue ? '‼️ ' : ''}Overdue: {formatTimestamp(overdueDate)}</span>
                                  </div>
                                </>
                              ) : (
                                <>
                                  <span style={{ color: isOverdue ? 'var(--da-rose)' : 'var(--da-muted)', fontWeight: isOverdue ? 600 : 400 }}>
                                    {isOverdue ? `‼️ Overdue (${t.dueAt})` : (t.dueAt ? `Due: ${t.dueAt}` : 'No deadline')}
                                  </span>
                                  {t.createdAt && (
                                    <span style={{ fontSize: '0.6rem', color: 'var(--da-dim)' }}>
                                      Added: {formatTimestamp(t.createdAt)}
                                    </span>
                                  )}
                                </>
                              )}
                            </div>

                            <button
                              type="button"
                              onClick={() => deleteTask(t.id)}
                              style={{ background: 'none', border: 'none', color: 'var(--da-dim)', cursor: 'pointer' }}
                              title="Delete task"
                            >
                              <IconTrash size={11} />
                            </button>
                          </div>
                        )
                      })
                    )}

                    <button className="notion-add-row-btn" onClick={() => setQuickTaskOpen(true)}>
                      <IconPlus size={12} /><span>New task</span>
                    </button>
                  </div>
                </div>

                {/* Assignment Workspace (long-form tasks) */}
                {assignmentTasks.length > 0 && (
                  <div className="task-workspace-block" style={{ marginTop: 16 }}>
                    <div className="task-workspace-header">
                      <span className="task-workspace-title">Assignment Workspace</span>
                    </div>
                    <div className="notion-task-table">
                      {assignmentTasks.map(t => {
                        const isDone = t.status === 'done'
                        const isOverdue = isTaskOverdue(t, currentTime)
                        return (
                          <div key={t.id} className="notion-task-row" style={{ gridTemplateColumns: '28px minmax(0,1.8fr) 90px 80px minmax(120px,1fr) 28px' }}>
                            <button className={`notion-check-btn ${isDone ? 'checked' : ''}`} onClick={() => toggleTask(t)} title={isDone ? 'Mark incomplete' : 'Mark complete'}>
                              <IconCheck size={10} />
                            </button>
                            <span className={`notion-task-title ${isDone ? 'done' : ''}`} title={t.title}>{t.title}</span>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: '0.65rem', color: 'var(--da-muted)' }}>
                              <span>{isDone ? 100 : 50}%</span>
                              <div style={{ width: 50, height: 3, background: 'var(--da-border)', borderRadius: 2, overflow: 'hidden' }}>
                                <div style={{ width: isDone ? '100%' : '50%', height: '100%', background: 'var(--da-amber)' }} />
                              </div>
                            </div>
                            <span className="notion-pill pill-progress">{isDone ? 'Completed' : 'In progress'}</span>
                            <span className="notion-task-date" style={{ color: isOverdue ? 'var(--da-rose)' : 'var(--da-muted)', fontWeight: isOverdue ? 600 : 400 }}>
                              {isOverdue ? `‼️ Overdue` : (t.dueAt ? t.dueAt : 'Ongoing')}
                            </span>
                            <button type="button" onClick={() => deleteTask(t.id)} style={{ background: 'none', border: 'none', color: 'var(--da-dim)', cursor: 'pointer' }} title="Delete"><IconTrash size={11} /></button>
                          </div>
                        )
                      })}
                    </div>
                  </div>
                )}
              </div>
            </section>

          {/* ── WEEKLY SCHEDULE ── */}
          <section aria-label="Weekly Schedule">
              <div className="schedule-section-wrap">
                <div className="schedule-header-bar">
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                    <span className="schedule-title">This Week's Schedule</span>
                    {calendarConnected ? (
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                        <span className="cal-connected-pill" title="Google Calendar connected and active">
                          <IconCheck size={10} /> Google Calendar Synced
                        </span>
                        <button
                          type="button"
                          className="cal-connect-pill"
                          onClick={handleSyncGCal}
                          disabled={calSyncing}
                          title="Refresh Google Calendar events"
                        >
                          {calSyncing ? 'Syncing...' : '↻ Sync'}
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        className="cal-connect-pill"
                        onClick={handleConnectGCal}
                        title="Connect with your Google Calendar"
                      >
                        <IconCalendar size={10} /> Sync Google Calendar
                      </button>
                    )}
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <button
                      type="button"
                      className="add-sched-event-btn"
                      onClick={() => setQuickEventOpen(!quickEventOpen)}
                      title="Add schedule block"
                    >
                      <IconPlus size={11} /> {quickEventOpen ? 'Cancel' : 'Add Event'}
                    </button>
                    <Link
                      href="/schedule"
                      className="schedule-action-btn"
                      style={{ textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: 5 }}
                    >
                      Open Schedule →
                    </Link>
                  </div>
                </div>

                {/* Quick Add Event Form */}
                {quickEventOpen && (
                  <form
                    onSubmit={handleQuickAddEvent}
                    style={{
                      display: 'flex',
                      flexWrap: 'wrap',
                      gap: 8,
                      padding: '12px',
                      background: 'var(--da-inset)',
                      border: '1px solid var(--da-border-light)',
                      borderRadius: 8,
                      alignItems: 'center',
                    }}
                  >
                    <input
                      autoFocus
                      required
                      placeholder="Event title (e.g. Bio 101 Lecture)..."
                      value={quickEventData.title}
                      onChange={(e) => setQuickEventData(prev => ({ ...prev, title: e.target.value }))}
                      style={{
                        flex: '1 1 200px',
                        background: 'var(--da-panel)',
                        border: '1px solid var(--da-border)',
                        borderRadius: 6,
                        padding: '6px 10px',
                        color: 'var(--da-text-bright)',
                        fontSize: '0.78rem',
                        outline: 'none',
                      }}
                    />
                    <input
                      type="date"
                      value={quickEventData.date}
                      onChange={(e) => setQuickEventData(prev => ({ ...prev, date: e.target.value }))}
                      style={{
                        background: 'var(--da-panel)',
                        border: '1px solid var(--da-border)',
                        borderRadius: 6,
                        padding: '6px 10px',
                        color: 'var(--da-text-bright)',
                        fontSize: '0.78rem',
                        outline: 'none',
                      }}
                    />
                    <select
                      value={quickEventData.timeSlot}
                      onChange={(e) => setQuickEventData(prev => ({ ...prev, timeSlot: e.target.value }))}
                      style={{
                        background: 'var(--da-panel)',
                        border: '1px solid var(--da-border)',
                        borderRadius: 6,
                        padding: '6px 10px',
                        color: 'var(--da-text-bright)',
                        fontSize: '0.78rem',
                        outline: 'none',
                      }}
                    >
                      <option value="8:00 AM - 9:00 AM">8:00 AM - 9:00 AM</option>
                      <option value="9:00 AM - 10:00 AM">9:00 AM - 10:00 AM</option>
                      <option value="10:00 AM - 11:00 AM">10:00 AM - 11:00 AM</option>
                      <option value="11:00 AM - 12:00 PM">11:00 AM - 12:00 PM</option>
                      <option value="12:00 PM - 1:00 PM">12:00 PM - 1:00 PM</option>
                      <option value="1:00 PM - 2:00 PM">1:00 PM - 2:00 PM</option>
                      <option value="2:00 PM - 3:00 PM">2:00 PM - 3:00 PM</option>
                      <option value="3:00 PM - 4:00 PM">3:00 PM - 4:00 PM</option>
                      <option value="4:00 PM - 5:00 PM">4:00 PM - 5:00 PM</option>
                      <option value="5:00 PM - 6:00 PM">5:00 PM - 6:00 PM</option>
                    </select>
                    <select
                      value={quickEventData.type}
                      onChange={(e) => setQuickEventData(prev => ({ ...prev, type: e.target.value }))}
                      style={{
                        background: 'var(--da-panel)',
                        border: '1px solid var(--da-border)',
                        borderRadius: 6,
                        padding: '6px 10px',
                        color: 'var(--da-text-bright)',
                        fontSize: '0.78rem',
                        outline: 'none',
                      }}
                    >
                      <option value="class">Class</option>
                      <option value="study_session">Study Session</option>
                      <option value="assignment">Assignment</option>
                      <option value="exam">Exam</option>
                      <option value="personal">Personal</option>
                    </select>
                    <button type="submit" className="schedule-action-btn" style={{ padding: '6px 14px' }}>Save</button>
                    <button type="button" className="add-sched-event-btn" onClick={() => setQuickEventOpen(false)}>Cancel</button>
                  </form>
                )}

                <div className="schedule-table-container">
                  {displayedEvents.length === 0 ? (
                    <div style={{ padding: '24px 16px', textAlign: 'center', color: 'var(--da-dim)', fontSize: '0.74rem' }}>
                      {selectedDate ? (
                        <>
                          No schedule blocks for {selectedDate}.{' '}
                          <button
                            type="button"
                            onClick={() => setSelectedDate(null)}
                            style={{ background: 'none', border: 'none', color: 'var(--da-amber)', cursor: 'pointer', textDecoration: 'underline' }}
                          >
                            Show all
                          </button>
                        </>
                      ) : (
                        <>
                          No schedule blocks yet.{' '}
                          <Link href="/schedule" style={{ color: 'var(--da-amber)', textDecoration: 'none' }}>
                            Open Schedule →
                          </Link>
                        </>
                      )}
                    </div>
                  ) : (
                    <table className="schedule-table">
                      <thead>
                        <tr>
                          <th style={{ width: 55 }}>Day</th>
                          <th style={{ width: 75 }}>Date</th>
                          <th>Event</th>
                          <th style={{ width: 130 }}>Time</th>
                        </tr>
                      </thead>
                      <tbody>
                        {displayedEvents.slice(0, 8).map(ev => {
                          const startDate = ev.start ? new Date(ev.start) : null
                          const dayLabel = ev.day || (startDate ? startDate.toLocaleDateString(undefined, { weekday: 'short' }) : '—')
                          const dateLabel2 = startDate ? startDate.toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) : (ev.date || '')
                          const timeLabel = ev.timeSlot || ev.time || (startDate ? startDate.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' }) : '')
                          const isGCal = ev.source === 'google_calendar'
                          return (
                            <tr key={ev.id}>
                              <td className="sched-day-cell">{dayLabel}</td>
                              <td className="sched-date-cell">{dateLabel2}</td>
                              <td className="sched-event-cell">
                                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                                  {isGCal && (
                                    <span style={{ fontSize: '0.62rem', background: 'rgba(66, 133, 244, 0.15)', color: '#4285F4', padding: '1px 5px', borderRadius: 4, fontWeight: 600 }}>GCal</span>
                                  )}
                                  {ev.title}
                                </span>
                              </td>
                              <td className="sched-time-cell">{timeLabel}</td>
                            </tr>
                          )
                        })}
                        {displayedEvents.length > 8 && (
                          <tr>
                            <td colSpan={4} style={{ textAlign: 'center', color: 'var(--da-dim)', fontSize: '0.68rem', padding: '8px' }}>
                              +{displayedEvents.length - 8} more events — <Link href="/schedule" style={{ color: 'var(--da-amber)', textDecoration: 'none' }}>View all</Link>
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  )}
                </div>
              </div>
            </section>

          {/* ── ACTIVITY HEATMAP ── */}
          <section aria-label="Activity Heatmap">
              <div className="section-divider-title">
                <span className="section-divider-text">Activity & Study Heatmap</span>
              </div>

              <div className="heatmap-container-card">
                <div className="heatmap-card-header">
                  <div className="heatmap-card-header-left">
                    <div className="heatmap-icon-box"><IconBarChart size={15} /></div>
                    <div className="heatmap-header-titles">
                      <h3>Daily Rhythm & Productivity</h3>
                      <p>Completed tasks, deadlines & study sessions</p>
                    </div>
                  </div>
                  <div className="heatmap-stats-badges">
                    <span className="heatmap-badge" style={{ color: 'var(--da-rose)' }}>
                      <IconFlame size={11} /> {streakDays} Day Streak
                    </span>
                    <span className="heatmap-badge" style={{ color: 'var(--da-amber)' }}>
                      <IconCheckCircle size={11} /> {totalActivitiesCount} Logged
                    </span>
                    {selectedDate && (
                      <button className="start-day-btn" style={{ padding: '2px 9px', fontSize: '0.65rem' }} onClick={() => setSelectedDate(null)}>
                        Clear {selectedDate} ✕
                      </button>
                    )}
                  </div>
                </div>

                <div className="heatmap-scroll-wrap">
                  <div className="heatmap-grid-inner">
                    <div className="heatmap-month-row">
                      {monthHeaders.map(m => (
                        <span key={`${m.colIndex}-${m.label}`} className="heatmap-month-label" style={{ left: `${m.colIndex * 15.5}px` }}>
                          {m.label}
                        </span>
                      ))}
                    </div>
                    <div className="heatmap-matrix-with-days">
                      <div className="heatmap-day-labels-col">
                        <span>Mon</span><span>Wed</span><span>Fri</span>
                      </div>
                      <div className="heatmap-columns-group">
                        {heatmapCols.map((col, colIdx) => (
                          <div key={colIdx} className="heatmap-col-day">
                            {col.map(day => (
                              <div
                                key={day.key}
                                className={`heatmap-square lvl-${day.level} ${selectedDate === day.key ? 'selected' : ''}`}
                                title={`${day.key}: ${day.count} ${day.count === 1 ? 'activity' : 'activities'}`}
                                onClick={() => setSelectedDate(selectedDate === day.key ? null : day.key)}
                              />
                            ))}
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>

                <div className="heatmap-card-footer">
                  <span>{selectedDate ? `Showing items for ${selectedDate}` : 'Past 28 weeks of academic activity'}</span>
                  <div className="heatmap-legend-group">
                    <span>Less</span>
                    <span className="legend-swatch" style={{ background: '#151412', border: '1px solid #23201c' }} />
                    <span className="legend-swatch" style={{ background: '#4a3828' }} />
                    <span className="legend-swatch" style={{ background: '#7d5b3d' }} />
                    <span className="legend-swatch" style={{ background: '#b88755' }} />
                    <span className="legend-swatch" style={{ background: '#e6b17e' }} />
                    <span>More</span>
                  </div>
                </div>
              </div>
            </section>

          {/* ── Study Hub Footer ── */}
          <footer className="study-hub-footer">
            <div className="section-divider-title" style={{ width: '100%' }}>
              <span className="section-divider-text">Study Hub</span>
            </div>
            <div className="study-hub-quote">YOU are stronger THAN you think.</div>
          </footer>

        </main>

        {/* ═══════════════════════════════════════════════════════════
            RIGHT COLUMN — Clock Tiles + Quote + Study Goals + Stats
            ═══════════════════════════════════════════════════════════ */}
        <aside className="academics-right-col">

          {/* ── Tile-Style Clock ── */}
          <div className="tile-clock-card">
            <div className="tile-clock-display">
              <div className="tile-clock-block">
                <span className="tile-clock-num">{pad(hours12)}</span>
              </div>
              <span className="tile-clock-sep">:</span>
              <div className="tile-clock-block">
                <span className="tile-clock-num">{pad(minutes)}</span>
              </div>
            </div>
            <div className="tile-clock-meta">
              <span className="tile-clock-ampm">{isAM ? 'AM' : 'PM'}</span>
              <span className="tile-clock-weekday">{weekdayLabel}</span>
            </div>
            <div className="tile-clock-date-label">{dateLabel}</div>
          </div>

          {/* ── Motivational Quote ── */}
          <div className="quote-block">
            <div className="quote-icon">"</div>
            <p className="quote-text">{quoteOfDay.text}</p>
            <div className="quote-attribution">{quoteOfDay.attr}</div>
          </div>

          {/* ── Study Goals Checklist ── */}
          <div className="study-goals-card">
            <div className="goals-title">
              <IconTarget size={11} />
              Study Goals
            </div>

            {studyGoals.map(goal => (
              <div key={goal.id} className="goal-item" onClick={() => toggleGoal(goal.id)}>
                <div className={`goal-checkbox ${goal.done ? 'checked' : ''}`}>
                  {goal.done && <IconCheck size={8} />}
                </div>
                <span className={`goal-text ${goal.done ? 'done' : ''}`}>{goal.text}</span>
              </div>
            ))}

            <button className="add-goal-btn">
              <IconPlus size={10} /> New
            </button>
          </div>
        </aside>

      </div>{/* end academics-body */}

    </div>
  )
}
