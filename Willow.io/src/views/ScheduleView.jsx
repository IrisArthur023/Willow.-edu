import React, { useState, useEffect, useMemo, useReducer } from 'react'
import { Link } from 'wouter'
import { useAuth } from '../AuthContext'
import { studyApi } from '../services/studyApi'
import { featureApi } from '../services/featureApi'
import { timeSlotToIso } from '../features/planner/dateTime'
import { calendarConnectionReducer, initialCalendarState } from '../features/calendar/connectionState'
import { getUpcomingHolidays } from '../services/holidays'
import { fetchCurrentWeather, fetchWeeklyWeather } from '../services/weatherApi'
import {
  fetchCalendarColors,
} from '../services/googleCalendarApi'
import {
  Plus,
  Search,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  X,
  Trash2,
  Calendar,
  LogOut,
  RefreshCw,
  Lock,
  ArrowLeft,
  Menu,
  Home,
  CloudSun,
  Check,
} from 'lucide-react'
import './ScheduleView.css'

// ─────────────────────────────────────────────────────────────────────────────
// Constants
// ─────────────────────────────────────────────────────────────────────────────
const WEEKDAYS = ['Mon', 'Tues', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
const TIME_SLOTS = [
  '8:00 AM - 9:00 AM',  '9:00 AM - 10:00 AM', '10:00 AM - 11:00 AM',
  '11:00 AM - 12:00 PM','12:00 PM - 1:00 PM',  '1:00 PM - 2:00 PM',
  '2:00 PM - 3:00 PM',  '3:00 PM - 4:00 PM',   '4:00 PM - 5:00 PM',
  '5:00 PM - 6:00 PM',  '6:00 PM - 7:00 PM',   '7:00 PM - 8:00 PM',
]
const HOLIDAY_EVENTS = getUpcomingHolidays()

const pad = (n) => String(n).padStart(2, '0')
const toDateKey = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`

function formatEventTime(ev) {
  if (ev.timeSlot) {
    return ev.timeSlot.split('-')[0].trim()
  }
  if (ev.start && ev.start.includes('T')) {
    try {
      const d = new Date(ev.start)
      return d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })
    } catch {
      return ''
    }
  }
  return ''
}

function getEventChipStyle(ev, calColors = {}) {
  // If user selected or Google Calendar assigned color
  if (ev.colorId && calColors?.event?.[ev.colorId]) {
    const c = calColors.event[ev.colorId]
    return {
      background: c.background ? `${c.background}35` : 'rgba(255,255,255,0.08)',
      border: `1px solid ${c.background || 'rgba(255,255,255,0.25)'}`,
      color: c.foreground || '#ffffff',
      dotColor: c.background || '#ffffff',
    }
  }
  const type = ev.type || 'class'
  switch (type) {
    case 'class':
    case 'study':
      return {
        background: 'rgba(30, 58, 138, 0.40)',
        border: '1px solid rgba(59, 130, 246, 0.50)',
        color: '#bfdbfe',
        dotColor: '#3b82f6',
      }
    case 'exam':
      return {
        background: 'rgba(159, 18, 57, 0.40)',
        border: '1px solid rgba(244, 63, 94, 0.50)',
        color: '#fda4af',
        dotColor: '#f43f5e',
      }
    case 'meeting':
      return {
        background: 'rgba(88, 28, 135, 0.40)',
        border: '1px solid rgba(168, 85, 247, 0.50)',
        color: '#e9d5ff',
        dotColor: '#a855f7',
      }
    case 'milestone':
      return {
        background: 'rgba(6, 78, 59, 0.40)',
        border: '1px solid rgba(16, 185, 129, 0.50)',
        color: '#a7f3d0',
        dotColor: '#10b981',
      }
    case 'break':
      return {
        background: 'rgba(154, 52, 18, 0.40)',
        border: '1px solid rgba(249, 115, 22, 0.50)',
        color: '#fed7aa',
        dotColor: '#f97316',
      }
    default:
      return {
        background: 'rgba(30, 41, 59, 0.45)',
        border: '1px solid rgba(100, 116, 139, 0.40)',
        color: '#cbd5e1',
        dotColor: '#94a3b8',
      }
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// Google SVG Icon
// ─────────────────────────────────────────────────────────────────────────────
function GoogleIcon({ size = 18 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/>
      <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/>
      <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"/>
      <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/>
      <path fill="none" d="M0 0h48v48H0z"/>
    </svg>
  )
}

// ─────────────────────────────────────────────────────────────────────────────
// Seasonal Background Slideshow — full-page, auto-advances every 8 s
// Season is determined by the current calendar month.
// ─────────────────────────────────────────────────────────────────────────────

function getSeason(month) {
  // month: 0-indexed. Northern hemisphere seasons.
  if (month >= 2 && month <= 4) return 'spring'
  if (month >= 5 && month <= 7) return 'summer'
  if (month >= 8 && month <= 10) return 'autumn'
  return 'winter'
}

function SeasonalBackground({ date }) {
  const { user } = useAuth()
  const uid = user?.uid || user?.id
  const month = date.getMonth()
  const season = getSeason(month)
  const [photos, setPhotos] = useState([])
  const [slideIdx, setSlideIdx] = useState(0)

  useEffect(() => {
    let active = true
    setSlideIdx(0)
    featureApi.listPhotos(uid, season).then(list => { if (active) setPhotos((list || []).slice(0, 12)) }).catch(() => { if (active) setPhotos([]) })
    return () => { active = false }
  }, [uid, season])

  useEffect(() => {
    if (photos.length < 2) return undefined
    const interval = setInterval(() => setSlideIdx(prev => (prev + 1) % photos.length), 8000)
    return () => clearInterval(interval)
  }, [photos.length])

  return (
    <div className="seasonal-bg-root" aria-hidden="true">
      {photos.map((photo, i) => (
        <div
          key={photo.id || photo.src || photo.url}
          className="seasonal-bg-slide"
          style={{
            opacity: i === slideIdx ? 1 : 0,
            transition: 'opacity 1s ease-in-out',
          }}
        >
          <img
            src={photo.src || photo.url}
            alt=""
            loading={i === slideIdx ? 'eager' : 'lazy'}
            className="seasonal-bg-img"
          />
        </div>
      ))}

      {photos.length === 0 && <div className={`seasonal-bg-fallback seasonal-bg-${season}`} />}

      {/* Dark moody overlay for contrast inspired by reference dark UI */}
      <div className="seasonal-bg-overlay" />

      {/* Season label badge */}
      <div className="seasonal-bg-badge">
        {season === 'winter' ? '❄️' : season === 'spring' ? '🌸' : season === 'summer' ? '☀️' : '🍂'}
        <span>{photos[slideIdx]?.label || (photos.length ? 'Your seasonal photos' : 'A quiet place to plan')}</span>
      </div>
    </div>
  )
}

// ─────────────────────────────────────────────────────────────────────────────
// Google Calendar Authentication Gate Screen (matches reference aesthetic)
// ─────────────────────────────────────────────────────────────────────────────
function CalendarAuthGate({ onAuthenticated, onConnecting, uid, initialError = '', tokenExpired = false }) {
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(initialError)

  async function handleSignIn() {
    setLoading(true)
    setError('')
    onConnecting?.()
    try {
      await studyApi.connectCalendar(uid, window.location.pathname)
    } catch (err) {
      setError(err?.message || 'Authentication was cancelled or failed.')
      onAuthenticated?.('failed', err?.message)
      setLoading(false)
    }
  }

  return (
    <div className="grove-auth-screen">
      <div className="grove-auth-bg" aria-hidden="true" />
      <div className="grove-auth-container">
        {/* Left Hero Section */}
        <div className="grove-auth-hero-col">
          <div className="grove-auth-brand-tag">GROVE.</div>

          <div className="grove-auth-hero-center">
            <h1 className="grove-auth-giant-title">
              <span className="grove-title-white">DO IT</span>
              <span className="grove-title-green">TIRED.</span>
            </h1>

            <p className="grove-auth-hero-sub">
              Sync your calendar effortlessly. Your classes, deadlines and study sessions stay organized in one place.
            </p>
          </div>

          <div className="grove-auth-hero-footer">
            Your study time and calendar stay private to you.
          </div>
        </div>

        {/* Right Floating Dark Card */}
        <div className="grove-auth-card-col">
          <div className="grove-auth-glass-card">
            {/* Step progress header */}
            <div className="grove-auth-step-row">
              <span className="grove-auth-step-text">
                Step 1 of 2 · Calendar Access
              </span>
              <div className="grove-auth-step-track">
                <div className="grove-auth-step-fill" style={{ width: '50%' }} />
              </div>
            </div>

            {/* Pill Tab Switcher */}
            <div className="grove-auth-tab-pill">
              <button type="button" className="grove-auth-pill-tab active" style={{ width: '100%' }}>
                Google Calendar
              </button>
            </div>

            {/* Card Titles */}
            <h2 className="grove-auth-card-heading">Connect Google Calendar</h2>
            <p className="grove-auth-card-subheading">
              Grove asks to see your name and email, read your calendar events, and check free/busy times so it can place study sessions around your plans. Access is read-only: Grove cannot create, edit, or delete calendar events. Your backend handles Google’s authorization and keeps the tokens.
            </p>

            {error && <div className="grove-auth-error-msg" role="alert">{error}</div>}

            <button
              type="button"
              className="grove-auth-google-btn"
              onClick={handleSignIn}
              disabled={loading}
              style={{ marginTop: 20 }}
            >
              <GoogleIcon size={18} />
              <span>{loading ? 'Connecting Google Calendar…' : tokenExpired ? 'Reconnect Google Calendar' : 'Connect calendar'}</span>
            </button>

            <div className="grove-auth-or-divider" style={{ marginTop: 24 }}>
              <span>or keep planning here</span>
            </div>

            <button type="button" className="grove-auth-guest-link" onClick={onAuthenticated}>
              Continue without connecting <ArrowLeft size={13} />
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}

// ─────────────────────────────────────────────────────────────────────────────
// Weather Widget Component (Temp, Humidity, Wind Gust, Precip, Past & Forecast)
// ─────────────────────────────────────────────────────────────────────────────
function WeatherWidget() {
  const [current, setCurrent] = useState(null)
  const [weekly, setWeekly] = useState([])
  const [loading, setLoading] = useState(true)
  const [tab, setTab] = useState('current') // 'current' | 'past' | 'forecast'

  useEffect(() => {
    let alive = true
    Promise.all([fetchCurrentWeather(), fetchWeeklyWeather()])
      .then(([cur, wk]) => {
        if (!alive) return
        setCurrent(cur)
        setWeekly(wk)
      })
      .catch(() => {})
      .finally(() => { if (alive) setLoading(false) })
    return () => { alive = false }
  }, [])

  const todayStr = toDateKey(new Date())
  const pastDays = useMemo(() => weekly.filter((d) => d.date < todayStr), [weekly, todayStr])
  const futureDays = useMemo(() => weekly.filter((d) => d.date >= todayStr), [weekly, todayStr])

  return (
    <div className="cal-weather-panel">
      {/* Hero Temperature & Condition */}
      <div className="cal-weather-hero">
        <div className="cal-weather-temp-row">
          <span className="cal-weather-hero-temp">
            {current?.temp != null ? `${current.temp}°` : '39°'}
          </span>
          <span className="cal-weather-hero-icon">{current?.icon ?? '☀️'}</span>
        </div>
        <div className="cal-weather-hero-cond">
          {current?.condition || 'Clear'}
        </div>
      </div>

      {/* Weather Metrics requested by user:
          - Temperature
          - Humidity (%)
          - Wind Gust (knots)
          - Precipitation
      */}
      <div className="cal-weather-metrics-grid">
        <div className="cal-weather-metric-cell">
          <span className="cal-metric-title">Humidity</span>
          <span className="cal-metric-val">{current?.humidity != null ? `${current.humidity}%` : '48%'}</span>
        </div>
        <div className="cal-weather-metric-cell">
          <span className="cal-metric-title">Wind Gust</span>
          <span className="cal-metric-val">{current?.windGustKnots != null ? `${current.windGustKnots} kts` : '12.4 kts'}</span>
        </div>
        <div className="cal-weather-metric-cell">
          <span className="cal-metric-title">Precipitation</span>
          <span className="cal-metric-val">{current?.precipIntensity != null ? `${current.precipIntensity} mm` : '0.0 mm'}</span>
        </div>
      </div>

      {/* Tabs: Now, Last Week, Week Ahead */}
      <div className="cal-weather-tab-row">
        {[
          ['current', 'Now'],
          ['past', 'Last Week'],
          ['forecast', 'Week Ahead'],
        ].map(([key, label]) => (
          <button
            key={key}
            type="button"
            className={`cal-weather-tab-btn ${tab === key ? 'active' : ''}`}
            onClick={() => setTab(key)}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Tab Content */}
      <div className="cal-weather-tab-content">
        {tab === 'current' && (
          <div className="cal-weather-summary-text">
            <span>Current conditions for your study session: calm winds with clear visibility.</span>
          </div>
        )}

        {tab === 'past' && (
          <div className="cal-weather-day-list">
            {pastDays.slice(-7).map((d) => (
              <div key={d.date} className="cal-weather-day-item">
                <span className="cal-w-day-name">
                  {new Date(d.date + 'T12:00:00').toLocaleDateString(undefined, { weekday: 'short', month: 'numeric', day: 'numeric' })}
                </span>
                <span className="cal-w-day-icon">{d.icon}</span>
                <span className="cal-w-day-temp">{d.tempMax}° / {d.tempMin}°</span>
                <span className="cal-w-day-extra">💧{d.humidity}% | 💨{d.windGustKnots}kt</span>
              </div>
            ))}
          </div>
        )}

        {tab === 'forecast' && (
          <div className="cal-weather-day-list">
            {futureDays.slice(0, 7).map((d) => (
              <div key={d.date} className="cal-weather-day-item">
                <span className="cal-w-day-name">
                  {new Date(d.date + 'T12:00:00').toLocaleDateString(undefined, { weekday: 'short', month: 'numeric', day: 'numeric' })}
                </span>
                <span className="cal-w-day-icon">{d.icon}</span>
                <span className="cal-w-day-temp">{d.tempMax}° / {d.tempMin}°</span>
                <span className="cal-w-day-extra">💧{d.humidity}% | 💨{d.windGustKnots}kt</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}

// ─────────────────────────────────────────────────────────────────────────────
// Sidebar Dark Mini Calendar (matches image)
// ─────────────────────────────────────────────────────────────────────────────
function SidebarMiniCal({ selectedDate, onSelect, currentDate }) {
  const [viewDate, setViewDate] = useState(() => currentDate || new Date())
  const year = viewDate.getFullYear()
  const month = viewDate.getMonth()
  const today = toDateKey(new Date())

  const firstDay = new Date(year, month, 1).getDay()
  const daysInMonth = new Date(year, month + 1, 0).getDate()
  const startOffset = (firstDay + 6) % 7 // Monday start as in the reference image (M T W T F S S)
  const totalCells = Math.ceil((startOffset + daysInMonth) / 7) * 7

  const cells = []
  for (let i = 0; i < totalCells; i++) {
    const d = new Date(year, month, i - startOffset + 1)
    const key = toDateKey(d)
    cells.push({
      key,
      num: d.getDate(),
      inMonth: d.getMonth() === month,
      isToday: key === today,
      isSel: key === selectedDate,
    })
  }

  const monthLabel = viewDate.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })

  return (
    <div className="cal-sidebar-dark-cal">
      <div className="cal-sdc-header">
        <span className="cal-sdc-month-title">{monthLabel}</span>
        <div className="cal-sdc-nav">
          <button type="button" onClick={() => setViewDate(new Date(year, month - 1, 1))}>‹</button>
          <button type="button" onClick={() => setViewDate(new Date(year, month + 1, 1))}>›</button>
        </div>
      </div>

      <div className="cal-sdc-grid">
        {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((wd, i) => (
          <span key={i} className="cal-sdc-wd">{wd}</span>
        ))}
        {cells.map((c) => (
          <span
            key={c.key}
            className={[
              'cal-sdc-day',
              c.isToday ? 'today' : '',
              c.isSel ? 'selected' : '',
              !c.inMonth ? 'other-month' : '',
            ].filter(Boolean).join(' ')}
            onClick={() => onSelect(c.isSel ? null : c.key)}
          >
            {c.num}
          </span>
        ))}
      </div>
    </div>
  )
}

// ─────────────────────────────────────────────────────────────────────────────
// Main Schedule / Calendar View
// ─────────────────────────────────────────────────────────────────────────────
export default function ScheduleView() {
  const { user } = useAuth()
  const uid = user?.uid || user?.id

  // Verify Google Calendar through the backend; the planner remains usable offline.
  const [calendarState, dispatchCalendar] = useReducer(calendarConnectionReducer, initialCalendarState)
  const gcalAuthed = ['connected', 'syncing', 'sync_failed'].includes(calendarState.status)
  const [plannerReady, setPlannerReady] = useState(false)
  const [checkingAuth, setCheckingAuth] = useState(true)
  const lastSyncedAt = calendarState.lastSyncedAt
  const calendarSyncError = calendarState.status === 'sync_failed' ? calendarState.error : ''
  const calendarTokenExpired = calendarState.status === 'token_expired'
  const authError = calendarState.error || ''
  const [calendarConsentOpen, setCalendarConsentOpen] = useState(false)
  const [calendarConnecting, setCalendarConnecting] = useState(false)

  async function beginCalendarConnection() {
    setCalendarConnecting(true)
    dispatchCalendar({ type: 'CONNECT_START' })
    try {
      await studyApi.connectCalendar(uid, window.location.pathname)
    } catch (error) {
      dispatchCalendar({ type: 'CONNECT_FAILED', message: error.message || 'Could not start Google Calendar connection.' })
    } finally {
      setCalendarConnecting(false)
      setCalendarConsentOpen(false)
    }
  }

  // Handle ?calendar=connected, ?calendar=error and GET /api/study/calendar on mount.
  // Always verify with the backend — no client-side localStorage bypass.
  useEffect(() => {
    let alive = true
    const params = new URLSearchParams(window.location.search)
    const calStatus = params.get('calendar')
    // Clean the URL immediately regardless of outcome
    if (calStatus) window.history.replaceState({}, '', window.location.pathname)

    if (calStatus === 'error') {
      dispatchCalendar({ type: 'CONNECT_CANCELLED' })
      setPlannerReady(true)
      setCheckingAuth(false)
      return
    }

    // Always call the backend — even after the OAuth redirect (?calendar=connected).
    // This ensures we only open the calendar grid when the server has confirmed the token.
    studyApi.getCalendarConnectionStrict(uid)
      .then((conn) => {
        if (!alive) return
        if (conn && conn.connected) {
          if (conn.tokenExpired || conn.expired) dispatchCalendar({ type: 'TOKEN_EXPIRED' })
          else dispatchCalendar({ type: 'CONNECT_SUCCESS', lastSyncedAt: conn.lastSyncedAt })
          setPlannerReady(true)
        } else {
          dispatchCalendar({ type: 'DISCONNECTED' })
          setPlannerReady(true)
          // If the redirect said "connected" but the backend disagrees, something went wrong.
          if (calStatus === 'connected') {
            dispatchCalendar({ type: 'CONNECT_FAILED', message: 'Calendar connection could not be verified. Your planner is still available.' })
          }
        }
      })
      .catch(() => {
        if (!alive) return
        // Network / server down — always fail closed. Never bypass the gate.
        dispatchCalendar({ type: 'CONNECTION_CHECK_FAILED', message: 'Could not verify calendar connection. Check your network and try again.' })
        setPlannerReady(true)
      })
      .finally(() => {
        if (alive) setCheckingAuth(false)
      })

    return () => { alive = false }
  }, [uid])

  // Date & View modes
  const [currentDate, setCurrentDate] = useState(() => new Date())
  const [viewMode, setViewMode] = useState('month')
  const [selectedDate, setSelectedDate] = useState(null)
  const [searchQuery, setSearchQuery] = useState('')
  const [sidebarOpen, setSidebarOpen] = useState(true)
  const [filterTab, setFilterTab] = useState('all')
  const [viewMenuOpen, setViewMenuOpen] = useState(false)
  const viewMenuRef = React.useRef(null)

  useEffect(() => {
    function handleClickOutside(e) {
      if (viewMenuRef.current && !viewMenuRef.current.contains(e.target)) {
        setViewMenuOpen(false)
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [])

  function stepDate(direction) {
    setCurrentDate((prev) => {
      const n = new Date(prev)
      if (viewMode === 'month') {
        n.setMonth(n.getMonth() + direction)
      } else if (viewMode === 'week') {
        n.setDate(n.getDate() + direction * 7)
      } else {
        n.setDate(n.getDate() + direction)
      }
      return n
    })
  }

  const dateBadgeMonth = currentDate.toLocaleDateString(undefined, { month: 'short' }).toUpperCase()
  const dateBadgeDay = currentDate.getDate()

  const monthRangeLabel = useMemo(() => {
    const year = currentDate.getFullYear()
    const month = currentDate.getMonth()
    const lastDay = new Date(year, month + 1, 0).getDate()
    const monthShort = currentDate.toLocaleDateString(undefined, { month: 'short' })
    return `${monthShort} 1, ${year} – ${monthShort} ${lastDay}, ${year}`
  }, [currentDate])

  // Events & Colors
  const [localEvents, setLocalEvents] = useState([])
  const [localTasks, setLocalTasks] = useState([])
  const [gcalEvents, setGcalEvents] = useState([])
  const [calColors, setCalColors] = useState({ calendar: {}, event: {} })
  const [syncing, setSyncing] = useState(false)

  // Event modal
  const [modalOpen, setModalOpen] = useState(false)
  const [editingEvent, setEditingEvent] = useState(null)
  const [entryMode, setEntryMode] = useState('event')
  const [taskPriority, setTaskPriority] = useState('medium')
  const [formData, setFormData] = useState({
    title: '',
    date: toDateKey(new Date()),
    day: 'Monday',
    timeSlot: '9:00 AM - 10:00 AM',
    type: 'class',
    notes: '',
    colorId: '',
  })

  // Load events & colors once authenticated
  useEffect(() => {
    if (!plannerReady) return
    let alive = true
    if (uid) {
      studyApi.getEvents(uid).then((evts) => {
        if (alive && evts) setLocalEvents(evts || [])
      }).catch(() => {})
      studyApi.getTasks(uid).then((tasks) => {
        if (alive && tasks) setLocalTasks(tasks || [])
      }).catch(() => {})
    }
    if (gcalAuthed) {
      fetchCalendarColors().then((c) => { if (alive && c) setCalColors(c) })
    }
    const loadGcal = async () => {
      try {
        if (gcalAuthed && uid) {
          const synced = await studyApi.syncGoogleCalendar(uid)
          if (alive && synced && synced.length > 0) {
            setGcalEvents(synced)
            return
          }
        }
      } catch (_) {}
      if (alive) setGcalEvents([])
    }
    if (gcalAuthed) loadGcal()

    return () => { alive = false }
  }, [gcalAuthed, plannerReady, uid])

  // Combined events
  const allEvents = useMemo(() => {
    const setOfIds = new Set(localEvents.map((e) => e.id))
    const taskEvents = localTasks.filter(task => !['done', 'completed'].includes(String(task.status || '').toLowerCase()) && task.dueAt).map(task => {
      const due = new Date(task.dueAt)
      const end = new Date(due.getTime() + 60 * 60 * 1000)
      return { id: `task-${task.id}`, taskId: task.id, title: task.title, type: 'task', source: 'task', date: toDateKey(due), start: due.toISOString(), end: end.toISOString(), timeSlot: `${due.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })} - ${end.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}`, priority: task.priority }
    })
    return [...localEvents, ...gcalEvents.filter((e) => !setOfIds.has(e.id)), ...taskEvents]
  }, [localEvents, localTasks, gcalEvents])

  async function handleRefreshGCal() {
    setSyncing(true)
    dispatchCalendar({ type: 'SYNC_START' })
    try {
      const [evts, colors] = await Promise.all([studyApi.syncGoogleCalendar(uid), fetchCalendarColors()])
      if (evts) setGcalEvents(evts)
      if (colors) setCalColors(colors)
      dispatchCalendar({ type: 'SYNC_SUCCESS', lastSyncedAt: new Date().toISOString() })
    } catch (err) {
      if (err.code === 'CALENDAR_TOKEN_EXPIRED') {
        dispatchCalendar({ type: 'TOKEN_EXPIRED', message: err.message })
      } else dispatchCalendar({ type: 'SYNC_FAILED', message: err.message || 'Calendar sync failed. Try again.' })
    } finally {
      setSyncing(false)
    }
  }

  async function handleSignOutGCal() {
    if (!uid || !window.confirm('Disconnect Google Calendar? Grove will stop syncing your calendar.')) return
    try {
      await studyApi.disconnectCalendar(uid)
      dispatchCalendar({ type: 'DISCONNECTED' })
      setGcalEvents([])
    } catch (error) {
      dispatchCalendar({ type: 'SYNC_FAILED', message: error.message || 'Could not disconnect Google Calendar.' })
    }
  }

  // ── Month Cells computation (Monday-start matching reference image) ──
  const today = useMemo(() => new Date(), [])
  const monthCells = useMemo(() => {
    const year = currentDate.getFullYear()
    const month = currentDate.getMonth()
    const firstDayRaw = new Date(year, month, 1).getDay() // 0 = Sun, 1 = Mon, ...
    const startOffset = (firstDayRaw + 6) % 7 // Mon = 0, Sun = 6
    const daysInMonth = new Date(year, month + 1, 0).getDate()
    const daysInPrev = new Date(year, month, 0).getDate()

    const cells = []
    // filler days from prev month
    for (let i = startOffset - 1; i >= 0; i--) {
      const dayNum = daysInPrev - i
      const d = new Date(year, month - 1, dayNum)
      cells.push({
        date: d,
        dateString: toDateKey(d),
        dayNumber: dayNum,
        dayName: DAY_NAMES[d.getDay()],
        isCurrentMonth: false,
        isToday: toDateKey(d) === toDateKey(today),
      })
    }
    // days in current month
    for (let dayNum = 1; dayNum <= daysInMonth; dayNum++) {
      const d = new Date(year, month, dayNum)
      cells.push({
        date: d,
        dateString: toDateKey(d),
        dayNumber: dayNum,
        dayName: DAY_NAMES[d.getDay()],
        isCurrentMonth: true,
        isToday: toDateKey(d) === toDateKey(today),
      })
    }
    // filler days next month
    const total = cells.length > 35 ? 42 : 35
    const remaining = total - cells.length
    for (let dayNum = 1; dayNum <= remaining; dayNum++) {
      const d = new Date(year, month + 1, dayNum)
      cells.push({
        date: d,
        dateString: toDateKey(d),
        dayNumber: dayNum,
        dayName: DAY_NAMES[d.getDay()],
        isCurrentMonth: false,
        isToday: toDateKey(d) === toDateKey(today),
      })
    }
    return cells
  }, [currentDate, today])

  // Week cells for Week view
  const weekCells = useMemo(() => {
    const curr = new Date(currentDate)
    const day = curr.getDay()
    const diff = (day + 6) % 7
    const monday = new Date(curr)
    monday.setDate(curr.getDate() - diff)

    const days = []
    for (let i = 0; i < 7; i++) {
      const d = new Date(monday)
      d.setDate(monday.getDate() + i)
      days.push({
        date: d,
        dateString: toDateKey(d),
        dayNumber: d.getDate(),
        dayName: DAY_NAMES[d.getDay()],
        weekdayShort: WEEKDAYS[i],
        isCurrentMonth: d.getMonth() === currentDate.getMonth(),
        isToday: toDateKey(d) === toDateKey(today),
      })
    }
    return days
  }, [currentDate, today])

  function getEventsForCell(dateStr, dayName) {
    return allEvents.filter((ev) => {
      if (searchQuery.trim() && !ev.title?.toLowerCase().includes(searchQuery.toLowerCase())) return false
      if (selectedDate && dateStr !== selectedDate) return false

      if (filterTab === 'shared' && ev.source !== 'google_calendar' && ev.type !== 'meeting') return false
      if (filterTab === 'public' && ev.type !== 'class') return false
      if (filterTab === 'archived') {
        const evDate = ev.date || (ev.start ? ev.start.slice(0, 10) : '')
        if (evDate >= toDateKey(today)) return false
      }

      if (ev.date && ev.date === dateStr) return true
      if (ev.start && ev.start.startsWith(dateStr)) return true
      if (ev.day && ev.day.toLowerCase() === dayName.toLowerCase() && !ev.allDay) return true
      return false
    })
  }

  function openCreateModal(dateStr = toDateKey(currentDate), dayName = 'Monday') {
    setEditingEvent(null)
    setEntryMode('event')
    setTaskPriority('medium')
    setFormData({
      title: '',
      date: dateStr,
      day: dayName,
      timeSlot: '9:00 AM - 10:00 AM',
      type: 'class',
      notes: '',
      colorId: '',
    })
    setModalOpen(true)
  }

  function openEditModal(event) {
    setEditingEvent(event)
    setEntryMode(event.source === 'task' ? 'task' : 'event')
    setTaskPriority(event.priority || 'medium')
    setFormData({
      title: event.title || '',
      date: event.date || (event.start ? event.start.slice(0, 10) : toDateKey(currentDate)),
      day: event.day || 'Monday',
      timeSlot: event.timeSlot || '9:00 AM - 10:00 AM',
      type: event.type || 'class',
      notes: event.notes || '',
      colorId: event.colorId || '',
    })
    setModalOpen(true)
  }

  async function handleSaveEvent(e) {
    e.preventDefault()
    if (!formData.title.trim()) return
    if (entryMode === 'task') {
      const payload = { title: formData.title.trim(), dueAt: new Date(`${formData.date}T23:59:00`).toISOString(), priority: taskPriority, status: 'not_started', notes: formData.notes.trim() || null }
      try {
        const task = editingEvent?.taskId
          ? await studyApi.updateTask(uid, editingEvent.taskId, payload)
          : await studyApi.createTask(uid, payload)
        setLocalTasks(current => editingEvent?.taskId ? current.map(item => item.id === editingEvent.taskId ? task : item) : [task, ...current])
        setModalOpen(false)
        setEditingEvent(null)
      } catch (error) { dispatchCalendar({ type: 'SYNC_FAILED', message: error.message || 'Could not save this task.' }) }
      return
    }
    const { start, end } = timeSlotToIso(formData.date, formData.timeSlot)
    const payload = {
      title: formData.title.trim(),
      date: formData.date,
      day: formData.day,
      timeSlot: formData.timeSlot,
      type: formData.type,
      notes: formData.notes.trim() || null,
      colorId: formData.colorId || null,
      start,
      end,
    }

    if (editingEvent?.id) {
      setLocalEvents((prev) =>
        prev.map((ev) => (ev.id === editingEvent.id ? { ...ev, ...payload } : ev))
      )
      if (uid) studyApi.updateEvent(uid, editingEvent.id, payload).catch(() => {})
    } else {
      const newEv = { ...payload, id: `evt_${Date.now()}` }
      setLocalEvents((prev) => [...prev, newEv])
      if (uid) studyApi.createEvent(uid, payload).catch(() => {})
    }
    setModalOpen(false)
    setEditingEvent(null)
  }

  async function handleDeleteEvent(id) {
    if (editingEvent?.source === 'task' && editingEvent?.taskId) {
      setLocalTasks(current => current.filter(task => task.id !== editingEvent.taskId))
      if (uid) studyApi.deleteTask(uid, editingEvent.taskId).catch(() => {})
      setModalOpen(false)
      setEditingEvent(null)
      return
    }
    setLocalEvents((prev) => prev.filter((ev) => ev.id !== id))
    setGcalEvents((prev) => prev.filter((ev) => ev.id !== id))
    if (uid) studyApi.deleteEvent(uid, id).catch(() => {})
    setModalOpen(false)
    setEditingEvent(null)
  }

  // While verifying calendar connection status on initial load
  if (checkingAuth) {
    return (
      <div className="grove-auth-screen" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <div style={{ color: '#8fa0b5', fontSize: 14 }}>Connecting to Google Calendar…</div>
      </div>
    )
  }

  // Offer calendar connection while keeping local planner features available.
  if (!plannerReady) {
    return (
      <CalendarAuthGate
        uid={uid}
        initialError={authError}
        tokenExpired={calendarTokenExpired}
        onConnecting={() => dispatchCalendar({ type: 'CONNECT_START' })}
        onAuthenticated={(status, message) => {
          if (status === 'failed') dispatchCalendar({ type: 'CONNECT_FAILED', message })
          else setPlannerReady(true)
        }}
      />
    )
  }

  const headerMonthYear = currentDate.toLocaleDateString(undefined, {
    month: 'long',
    year: 'numeric',
  })

  return (
    <div className="cal-container" role="main" aria-label="Interactive Calendar">

      {/* ── Full-page seasonal background slideshow (preserves background images) ── */}
      <SeasonalBackground date={currentDate} />

      {/* ── Left Sidebar (Weather widget, Dark Mini Calendar, Google Palette) ── */}
      {sidebarOpen && (
        <aside className="cal-left-sidebar">
          {/* Weather Widget (preserved as requested) */}
          <WeatherWidget />

          {/* Sidebar Dark Mini Calendar */}
          <SidebarMiniCal
            selectedDate={selectedDate}
            onSelect={setSelectedDate}
            currentDate={currentDate}
          />

          {/* Google Calendar palette & account sync indicator */}
          <div className="cal-gcal-sync-box">
          {gcalAuthed ? <>
            <div className="cal-gcal-status-row">
              <span className="cal-gcal-dot-active" />
              <span className="cal-gcal-sync-label">Google Calendar · {lastSyncedAt ? `synced ${new Date(lastSyncedAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}` : 'Connected'}</span>
              <button
                type="button"
                className="cal-gcal-icon-action"
                onClick={handleRefreshGCal}
                disabled={syncing}
                title="Sync events & colors"
              >
                <RefreshCw size={13} className={syncing ? 'cal-spin' : ''} />
              </button>
              <button
                type="button"
                className="cal-gcal-icon-action"
                onClick={handleSignOutGCal}
                title="Sign out of Google Calendar"
              >
                <LogOut size={13} />
              </button>
            </div>
            {calendarSyncError && <div className="calendar-sync-error" role="alert"><span>{calendarSyncError}</span><button type="button" onClick={handleRefreshGCal} disabled={syncing}>Retry</button></div>}

            {/* Palette display */}
            {Object.keys(calColors.event || {}).length > 0 && (
              <div className="cal-palette-swatches-preview">
                <span className="cal-palette-label">Standard Google Palette:</span>
                <div className="cal-palette-chips">
                  {Object.entries(calColors.event).slice(0, 11).map(([id, col]) => (
                    <span
                      key={id}
                      className="cal-palette-chip"
                      style={{ background: col.background }}
                      title={`Color ${id}: ${col.background}`}
                    />
                  ))}
                </div>
              </div>
            )}
          </> : <div className="cal-gcal-disconnected">
            <span className="cal-gcal-sync-label">{calendarTokenExpired ? 'Calendar access expired' : 'Google Calendar not connected'}</span>
            {authError && <p>{authError}</p>}
            <button type="button" className="btn-secondary" onClick={() => setCalendarConsentOpen(true)}>
              {calendarTokenExpired ? 'Reconnect Google Calendar' : 'Connect Google Calendar'}
            </button>
          </div>}
          </div>
        </aside>
      )}

      {/* ── Right Calendar Workspace (Untitled UI Reference Inspired) ── */}
      <main className="cal-right-workspace">

        {/* Top Breadcrumbs & Search Row */}
        <div className="cal-untitled-top-bar">
          <nav className="cal-breadcrumbs" aria-label="Breadcrumb">
            <Link href="/" className="cal-crumb-home" title="Return to Dashboard">
              <Home size={14} />
            </Link>
            <span className="cal-crumb-sep">›</span>
            <span className="cal-crumb-item">Grove</span>
            <span className="cal-crumb-sep">›</span>
            <span className="cal-crumb-item active">Calendar</span>
          </nav>

          <div className="cal-top-search-box">
            <Search size={15} className="cal-search-box-icon" />
            <input
              type="text"
              placeholder="Search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="cal-search-input"
              aria-label="Search events"
            />
            <kbd className="cal-search-kbd">⌘K</kbd>
          </div>
        </div>

        {/* Title & Filter Tabs Row */}
        <div className="cal-untitled-title-section">
          <h1 className="cal-main-heading">Calendar</h1>

          <div className="cal-filter-tabs-row">
            <div className="cal-filter-tabs" role="tablist">
              {[
                ['all', 'All events'],
                ['shared', 'Shared'],
                ['public', 'Public'],
                ['archived', 'Archived'],
              ].map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  role="tab"
                  aria-selected={filterTab === key}
                  className={`cal-filter-tab ${filterTab === key ? 'active' : ''}`}
                  onClick={() => setFilterTab(key)}
                >
                  {label}
                </button>
              ))}
            </div>

            {/* Weather & Tools Toggle */}
            <button
              type="button"
              className={`cal-sidebar-toggle-btn ${sidebarOpen ? 'active' : ''}`}
              onClick={() => setSidebarOpen((prev) => !prev)}
              title={sidebarOpen ? 'Hide Weather & Tools' : 'Show Weather & Tools'}
            >
              <CloudSun size={15} />
              <span>{sidebarOpen ? 'Hide Weather' : 'Weather & Tools'}</span>
            </button>
          </div>
        </div>

        {/* Controls Toolbar: Mini Date Badge + Title/Subtitle + Nav group + View Dropdown + Add event */}
        <div className="cal-untitled-controls-toolbar">
          <div className="cal-ctrl-left">
            <div className="cal-date-mini-badge" title="Selected Date">
              <span className="cal-mini-badge-month">{dateBadgeMonth}</span>
              <span className="cal-mini-badge-day">{dateBadgeDay}</span>
            </div>
            <div className="cal-date-title-block">
              <h2 className="cal-date-title">{headerMonthYear}</h2>
              <span className="cal-date-range-sub">{monthRangeLabel}</span>
            </div>
          </div>

          <div className="cal-ctrl-right">
            <button
              type="button"
              className="cal-ctrl-icon-btn"
              onClick={() => {
                const input = document.querySelector('.cal-search-input')
                if (input) input.focus()
              }}
              title="Search"
            >
              <Search size={16} />
            </button>

            <div className="cal-ctrl-btn-group">
              <button
                type="button"
                className="cal-ctrl-nav-btn"
                onClick={() => stepDate(-1)}
                aria-label="Previous period"
              >
                ‹
              </button>
              <button
                type="button"
                className="cal-ctrl-nav-btn today"
                onClick={() => setCurrentDate(new Date())}
              >
                Today
              </button>
              <button
                type="button"
                className="cal-ctrl-nav-btn"
                onClick={() => stepDate(1)}
                aria-label="Next period"
              >
                ›
              </button>
            </div>

            <div className="cal-view-dropdown-wrapper" ref={viewMenuRef}>
              <button
                type="button"
                className="cal-view-dropdown-btn"
                onClick={() => setViewMenuOpen((prev) => !prev)}
                aria-haspopup="listbox"
                aria-expanded={viewMenuOpen}
              >
                <span>{viewMode === 'month' ? 'Month view' : viewMode === 'week' ? 'Week view' : 'Day view'}</span>
                <ChevronDown size={14} />
              </button>
              {viewMenuOpen && (
                <div className="cal-view-dropdown-menu" role="listbox">
                  <button
                    type="button"
                    className={viewMode === 'month' ? 'active' : ''}
                    onClick={() => { setViewMode('month'); setViewMenuOpen(false); }}
                  >
                    Month view
                  </button>
                  <button
                    type="button"
                    className={viewMode === 'week' ? 'active' : ''}
                    onClick={() => { setViewMode('week'); setViewMenuOpen(false); }}
                  >
                    Week view
                  </button>
                  <button
                    type="button"
                    className={viewMode === 'day' ? 'active' : ''}
                    onClick={() => { setViewMode('day'); setViewMenuOpen(false); }}
                  >
                    Day view
                  </button>
                </div>
              )}
            </div>

            <button
              type="button"
              className="cal-add-event-btn"
              onClick={() => openCreateModal()}
            >
              <Plus size={16} />
              <span>Add event</span>
            </button>
          </div>
        </div>

        {/* Calendar Grid Area */}
        <div className="cal-untitled-grid-container">
          {viewMode === 'month' && (
            <div className="cal-untitled-grid">
              {/* Weekday headers: Mon, Tues, Wed, Thu, Fri, Sat, Sun */}
              <div className="cal-untitled-weekdays">
                {WEEKDAYS.map((wd) => (
                  <div key={wd} className="cal-untitled-wd-cell">{wd}</div>
                ))}
              </div>

              {/* Month days grid */}
              <div className="cal-untitled-days-grid">
                {monthCells.map((cell, idx) => {
                  const cellEvts = getEventsForCell(cell.dateString, cell.dayName)
                  const maxDisplay = 3
                  const visibleEvts = cellEvts.slice(0, maxDisplay)
                  const overflowCount = cellEvts.length - maxDisplay

                  return (
                    <div
                      key={`${cell.dateString}_${idx}`}
                      className={[
                        'cal-untitled-day-cell',
                        cell.isCurrentMonth ? '' : 'other-month',
                        cell.isToday ? 'is-today' : '',
                        cell.dateString === selectedDate ? 'is-selected' : '',
                      ].filter(Boolean).join(' ')}
                      onClick={() => {
                        setSelectedDate(cell.dateString === selectedDate ? null : cell.dateString)
                        openCreateModal(cell.dateString, cell.dayName)
                      }}
                    >
                      <div className="cal-untitled-cell-header">
                        <span className={`cal-untitled-cell-num ${cell.isToday ? 'today-badge' : ''}`}>
                          {cell.dayNumber}
                        </span>
                      </div>

                      <div className="cal-untitled-cell-events">
                        {visibleEvts.map((ev) => {
                          const styleInfo = getEventChipStyle(ev, calColors)
                          return (
                            <div
                              key={ev.id}
                              className="cal-untitled-chip"
                              style={{
                                background: styleInfo.background,
                                border: styleInfo.border,
                                color: styleInfo.color,
                              }}
                              onClick={(e) => {
                                e.stopPropagation()
                                openEditModal(ev)
                              }}
                              title={`${ev.title} (${ev.timeSlot || 'All day'})`}
                            >
                              <div className="cal-chip-left">
                                <span
                                  className="cal-chip-dot"
                                  style={{ background: styleInfo.dotColor }}
                                />
                                <span className="cal-chip-title">{ev.title}</span>
                              </div>
                              {formatEventTime(ev) && (
                                <span className="cal-chip-time">{formatEventTime(ev)}</span>
                              )}
                            </div>
                          )
                        })}

                        {overflowCount > 0 && (
                          <button
                            type="button"
                            className="cal-untitled-more-link"
                            onClick={(e) => {
                              e.stopPropagation()
                              setSelectedDate(cell.dateString)
                            }}
                          >
                            {overflowCount} more...
                          </button>
                        )}
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>
          )}

          {viewMode === 'week' && (
            <div className="cal-untitled-grid week-view">
              <div className="cal-untitled-weekdays">
                {weekCells.map((cell) => (
                  <div key={cell.dateString} className="cal-untitled-wd-cell">
                    <span className="cal-wd-name">{cell.weekdayShort}</span>
                    <span className={`cal-wd-num ${cell.isToday ? 'today-badge' : ''}`}>{cell.dayNumber}</span>
                  </div>
                ))}
              </div>

              <div className="cal-untitled-days-grid week-grid">
                {weekCells.map((cell) => {
                  const cellEvts = getEventsForCell(cell.dateString, cell.dayName)
                  return (
                    <div
                      key={cell.dateString}
                      className={[
                        'cal-untitled-day-cell',
                        cell.isToday ? 'is-today' : '',
                        cell.dateString === selectedDate ? 'is-selected' : '',
                      ].filter(Boolean).join(' ')}
                      onClick={() => {
                        setSelectedDate(cell.dateString === selectedDate ? null : cell.dateString)
                        openCreateModal(cell.dateString, cell.dayName)
                      }}
                    >
                      <div className="cal-untitled-cell-events">
                        {cellEvts.map((ev) => {
                          const styleInfo = getEventChipStyle(ev, calColors)
                          return (
                            <div
                              key={ev.id}
                              className="cal-untitled-chip"
                              style={{
                                background: styleInfo.background,
                                border: styleInfo.border,
                                color: styleInfo.color,
                              }}
                              onClick={(e) => {
                                e.stopPropagation()
                                openEditModal(ev)
                              }}
                            >
                              <div className="cal-chip-left">
                                <span className="cal-chip-dot" style={{ background: styleInfo.dotColor }} />
                                <span className="cal-chip-title">{ev.title}</span>
                              </div>
                              {formatEventTime(ev) && (
                                <span className="cal-chip-time">{formatEventTime(ev)}</span>
                              )}
                            </div>
                          )
                        })}
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>
          )}

          {viewMode === 'day' && (
            <div className="cal-untitled-day-single-view">
              <div className="cal-day-single-header">
                <h3>{currentDate.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })}</h3>
              </div>
              <div className="cal-day-single-events">
                {getEventsForCell(toDateKey(currentDate), DAY_NAMES[currentDate.getDay()]).map((ev) => {
                  const styleInfo = getEventChipStyle(ev, calColors)
                  return (
                    <div
                      key={ev.id}
                      className="cal-untitled-chip day-expanded-chip"
                      style={{
                        background: styleInfo.background,
                        border: styleInfo.border,
                        color: styleInfo.color,
                      }}
                      onClick={() => openEditModal(ev)}
                    >
                      <div className="cal-chip-left">
                        <span className="cal-chip-dot" style={{ background: styleInfo.dotColor }} />
                        <span className="cal-chip-title" style={{ fontSize: '13px' }}>{ev.title}</span>
                      </div>
                      <span className="cal-chip-time">{ev.timeSlot || 'All day'}</span>
                    </div>
                  )
                })}
                {getEventsForCell(toDateKey(currentDate), DAY_NAMES[currentDate.getDay()]).length === 0 && (
                  <div className="cal-no-events-prompt" onClick={() => openCreateModal(toDateKey(currentDate), DAY_NAMES[currentDate.getDay()])}>
                    <span>No events scheduled. Click to add an event.</span>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </main>

      {/* ── Create / Edit Event Modal ── */}
      {modalOpen && (
        <div
          className="cal-modal-backdrop"
          role="presentation"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) {
              setModalOpen(false)
              setEditingEvent(null)
            }
          }}
        >
          <form className="cal-modal" role="dialog" aria-modal="true" aria-labelledby="cal-modal-title" onSubmit={handleSaveEvent}>
            <div className="cal-modal-header">
              <h3 id="cal-modal-title">{editingEvent ? (entryMode === 'task' ? 'Edit task' : 'Edit event') : 'Add to your calendar'}</h3>
              <button
                type="button"
                className="cal-modal-close"
                onClick={() => {
                  setModalOpen(false)
                  setEditingEvent(null)
                }}
              >
                <X size={16} />
              </button>
            </div>

            {!editingEvent && <div className="cal-entry-mode-switch" role="group" aria-label="Choose what to add"><button type="button" className={entryMode === 'event' ? 'active' : ''} aria-pressed={entryMode === 'event'} onClick={() => setEntryMode('event')}>Event</button><button type="button" className={entryMode === 'task' ? 'active' : ''} aria-pressed={entryMode === 'task'} onClick={() => setEntryMode('task')}>Task</button></div>}

            <label className="cal-form-field">
              <span>Title</span>
              <input
                required
                autoFocus
                placeholder="e.g. Important Meeting, Bio 101 Lecture"
                value={formData.title}
                onChange={(e) => setFormData({ ...formData, title: e.target.value })}
              />
            </label>

            <div className="cal-form-row">
              <label className="cal-form-field">
                <span>Date</span>
                <input
                  type="date"
                  value={formData.date}
                  onChange={(e) => {
                    const parsed = new Date(e.target.value + 'T00:00:00')
                    setFormData({
                      ...formData,
                      date: e.target.value,
                      day: !isNaN(parsed.getTime()) ? DAY_NAMES[parsed.getDay()] : formData.day,
                    })
                  }}
                />
              </label>

              {entryMode === 'event' && <label className="cal-form-field">
              <span>Category</span>
                <select
                  value={formData.type}
                  onChange={(e) => setFormData({ ...formData, type: e.target.value })}
                >
                  <option value="class">Class</option>
                  <option value="study">Study Session</option>
                  <option value="meeting">Meeting</option>
                  <option value="break">Break / Personal</option>
                </select>
              </label>}
            </div>

            {entryMode === 'event' ? <label className="cal-form-field">
              <span>Time Slot</span>
              <select
                value={formData.timeSlot}
                onChange={(e) => setFormData({ ...formData, timeSlot: e.target.value })}
              >
                {TIME_SLOTS.map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>
            </label> : <label className="cal-form-field"><span>Priority</span><select value={taskPriority} onChange={event => setTaskPriority(event.target.value)}><option value="high">High</option><option value="medium">Medium</option><option value="low">Low</option></select></label>}

            {/* Standard Google Calendar Color Palette Selection */}
            {entryMode === 'event' && Object.keys(calColors.event || {}).length > 0 && (
              <div className="cal-form-field">
                <span>Event color</span>
                <div className="cal-color-picker-grid">
                  <span
                    className={`cal-color-circle ${!formData.colorId ? 'active' : ''}`}
                    style={{ background: '#516d84' }}
                    title="Default"
                    onClick={() => setFormData({ ...formData, colorId: '' })}
                  />
                  {Object.entries(calColors.event).map(([id, c]) => (
                    <span
                      key={id}
                      className={`cal-color-circle ${formData.colorId === id ? 'active' : ''}`}
                      style={{ background: c.background }}
                      title={`Color ${id}: ${c.background}`}
                      onClick={() => setFormData({ ...formData, colorId: id })}
                    />
                  ))}
                </div>
              </div>
            )}

            <label className="cal-form-field">
              <span>Notes / Description</span>
              <textarea
                rows={2}
                placeholder="Add meeting notes or location..."
                value={formData.notes}
                onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
              />
            </label>

            <div className="cal-modal-footer">
              {editingEvent && (
                <button
                  type="button"
                  className="cal-modal-delete-btn"
                  onClick={() => handleDeleteEvent(editingEvent.id)}
                >
                  <Trash2 size={13} /> Delete
                </button>
              )}
              <button
                type="button"
                className="cal-modal-cancel-btn"
                onClick={() => {
                  setModalOpen(false)
                  setEditingEvent(null)
                }}
              >
                Cancel
              </button>
              <button type="submit" className="cal-modal-save-btn">
                {editingEvent ? 'Save changes' : entryMode === 'task' ? 'Create task' : 'Create event'}
              </button>
            </div>
          </form>
        </div>
      )}

      {calendarConsentOpen && (
        <div className="cal-modal-backdrop" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) setCalendarConsentOpen(false) }}>
          <section className="cal-modal grove-calendar-consent" role="dialog" aria-modal="true" aria-labelledby="calendar-consent-title">
            <div className="cal-modal-header"><h3 id="calendar-consent-title">Connect Google Calendar</h3><button type="button" className="cal-modal-close" aria-label="Close" onClick={() => setCalendarConsentOpen(false)}><X size={16} /></button></div>
            <p>GROVE asks for your name, email, and profile details, read-only access to calendar event details, and read-only free/busy availability. This lets GROVE show your schedule and find room for study sessions. It cannot create, edit, or delete calendar events. Your backend handles Google’s authorization and tokens.</p>
            <div className="cal-modal-footer"><button type="button" className="cal-modal-cancel-btn" onClick={() => setCalendarConsentOpen(false)}>Not now</button><button type="button" className="cal-modal-save-btn" disabled={calendarConnecting} onClick={beginCalendarConnection}>{calendarConnecting ? 'Connecting…' : 'Continue to Google'}</button></div>
          </section>
        </div>
      )}

    </div>
  )
}

