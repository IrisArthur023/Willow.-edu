import React, { useState, useEffect, useMemo, useReducer, useRef, useCallback } from 'react'
import { createPortal } from 'react-dom'
import { Link } from 'wouter'
import { useAuth } from '../AuthContext'
import { studyApi } from '../services/studyApi'
import { featureApi } from '../services/featureApi'
import { timeSlotToIso } from '../features/planner/dateTime'
import { calendarConnectionReducer, initialCalendarState } from '../features/calendar/connectionState'
import { getUpcomingHolidays } from '../services/holidays'
import { fetchCurrentWeather, fetchWeeklyWeather } from '../services/weatherApi'
import NewTaskSheet from '../features/tasks/NewTaskSheet'
import {
  fetchCalendarColors,
} from '../services/googleCalendarApi'
import {
  Plus,
  Search,
  ChevronLeft,
  ChevronRight,
  X,
  Trash2,
  LogOut,
  RefreshCw,
  ArrowLeft,
  Sun,
  Cloud,
  CloudSun as CloudSunIcon,
  CloudRain,
  CloudSnow,
  CloudFog,
  CloudLightning,
  Wind,
  Droplets,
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

// Holidays become all-day calendar entries. Assumes each holiday has a title (or name) and a date (or start).
const HOLIDAY_CALENDAR_EVENTS = (Array.isArray(HOLIDAY_EVENTS) ? HOLIDAY_EVENTS : [])
  .map((holiday, index) => ({
    id: holiday.id || `holiday-${index}`,
    title: holiday.title || holiday.name || 'Holiday',
    date: holiday.date || (holiday.start ? String(holiday.start).slice(0, 10) : ''),
    type: 'holiday',
    source: 'holiday',
    allDay: true,
  }))
  .filter((holiday) => holiday.date)

// Hour-row height in the week grid (keep in sync with --hour-px in CalendarDesktop.css)
const HOUR_PX = 56

// Calendars shown in the sidebar. Each event maps to one of these keys (see calendarKey).
const MY_CALENDARS = [
  { key: 'classes', label: 'Classes', color: '#446955' },
  { key: 'tasks', label: 'Tasks', color: '#8B968E' },
  { key: 'study', label: 'Study sessions', color: '#BCBAB1' },
  { key: 'exams', label: 'Exams', color: '#DF8E82' },
  { key: 'other', label: 'Other', color: '#9D9C98' },
]
const OTHER_CALENDARS = [{ key: 'holidays', label: 'Holidays in Ghana', color: '#8B968E' }]

// Every bundled scene in public/pics, grouped by season for the background slideshow.
const BUNDLED_PHOTOS = [
  { id: 'spring-jap-3', season: 'spring', src: 'pics/Spring photos/jap.3.jpg', label: 'Spring in Japan' },
  { id: 'spring-jap-4', season: 'spring', src: 'pics/Spring photos/jap.4.jpg', label: 'Spring blossoms' },
  { id: 'spring-scot-1', season: 'spring', src: 'pics/Spring photos/scot.1.jpg', label: 'Scottish spring' },
  { id: 'summer-jap-2', season: 'summer', src: 'pics/Summer photos/Jap.2.jpg', label: 'Summer in Japan' },
  { id: 'summer-gh-1', season: 'summer', src: 'pics/Summer photos/Gh.1.png', label: 'Summer light' },
  { id: 'autumn-jap-5', season: 'autumn', src: 'pics/Autum photos/jap.5.jpg', label: 'Autumn in Japan' },
  { id: 'autumn-lond-1', season: 'autumn', src: 'pics/Autum photos/lond.1.jpg', label: 'Autumn in London' },
  { id: 'autumn-lond-2', season: 'autumn', src: 'pics/Autum photos/lond.2.jpg', label: 'Autumn glow' },
  { id: 'autumn-banner', season: 'autumn', src: 'pics/Autum photos/SignIn banner..jpg', label: 'Autumn banner' },
  { id: 'winter-jap-1', season: 'winter', src: 'pics/Winter photos/Jap.1.jpg', label: 'Winter in Japan' },
  { id: 'winter-nyc-1', season: 'winter', src: 'pics/Winter photos/NYC.1.jpg', label: 'New York winter' },
  { id: 'winter-uae-1', season: 'winter', src: 'pics/Winter photos/UAE .(1).jpg', label: 'Warm winter' },
  { id: 'winter-woods-1', season: 'winter', src: 'pics/Winter photos/woods.(1).png', label: 'Winter woods' },
]

const publicAsset = (path) => `${import.meta.env.BASE_URL}${path.split('/').map(encodeURIComponent).join('/')}`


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

// Which sidebar calendar an event belongs to
function calendarKey(ev) {
  if (ev.source === 'holiday') return 'holidays'
  if (ev.source === 'task' || ev.type === 'task') return 'tasks'
  if (ev.type === 'study') return 'study'
  if (ev.type === 'exam') return 'exams'
  if (ev.type === 'class' || ev.type === 'milestone') return 'classes'
  return 'other'
}

// Start and end as minutes from midnight, or null when the event has no clock time (all-day)
function eventSpan(ev) {
  if (ev.allDay) return null
  let start = ev.start
  let end = ev.end
  if ((!start || !start.includes('T')) && ev.timeSlot && ev.date) {
    try {
      ({ start, end } = timeSlotToIso(ev.date, ev.timeSlot))
    } catch {
      return null
    }
  }
  if (!start || !start.includes('T')) return null
  const s = new Date(start)
  if (Number.isNaN(s.getTime())) return null
  const e = end && end.includes('T') ? new Date(end) : null
  const startMin = s.getHours() * 60 + s.getMinutes()
  let endMin = e && !Number.isNaN(e.getTime()) ? e.getHours() * 60 + e.getMinutes() : startMin + 60
  if (endMin <= startMin) endMin = startMin + 30
  return { startMin, endMin: Math.min(endMin, 24 * 60) }
}

// Puts overlapping events side by side. Input must be sorted by start time.
function layoutLanes(items) {
  const out = []
  let cluster = []
  let clusterEnd = -1
  const flush = () => {
    const lanes = []
    cluster.forEach((item) => {
      let lane = lanes.findIndex((end) => end <= item.startMin)
      if (lane === -1) { lane = lanes.length; lanes.push(item.endMin) } else lanes[lane] = item.endMin
      item.lane = lane
    })
    cluster.forEach((item) => { item.laneCount = lanes.length })
    out.push(...cluster)
    cluster = []
  }
  items.forEach((item) => {
    if (cluster.length && item.startMin >= clusterEnd) { flush(); clusterEnd = -1 }
    cluster.push(item)
    clusterEnd = Math.max(clusterEnd, item.endMin)
  })
  if (cluster.length) flush()
  return out
}

function getEventChipStyle(ev, calColors = {}) {
  // If user selected or Google Calendar assigned color
  if (ev.colorId && calColors?.event?.[ev.colorId]) {
    const c = calColors.event[ev.colorId]
    return {
      background: c.background ? `${c.background}4D` : 'rgba(255,255,255,0.08)',
      border: '1px solid transparent',
      color: c.foreground || '#ffffff',
    }
  }
  const type = ev.type || 'class'
  switch (type) {
    case 'class':
    case 'study':
      return {
        background: 'var(--event-study-bg)',
        border: '1px solid transparent',
        color: 'var(--event-study-text)',
      }
    case 'exam':
      return {
        background: 'var(--event-exam-bg)',
        border: '1px solid transparent',
        color: 'var(--event-exam-text)',
      }
    case 'meeting':
      return {
        background: 'var(--event-meeting-bg)',
        border: '1px solid transparent',
        color: 'var(--event-meeting-text)',
      }
    case 'milestone':
      return {
        background: 'var(--event-study-bg)',
        border: '1px solid transparent',
        color: 'var(--event-study-text)',
      }
    case 'break':
      return {
        background: 'var(--event-break-bg)',
        border: '1px solid transparent',
        color: 'var(--event-break-text)',
      }
    default:
      return {
        background: 'var(--event-default-bg)',
        border: '1px solid transparent',
        color: 'var(--event-default-text)',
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
  const season = getSeason(date.getMonth())
  const [uploaded, setUploaded] = useState([])
  const [slideIdx, setSlideIdx] = useState(0)

  useEffect(() => {
    let active = true
    setSlideIdx(0)
    featureApi.listPhotos(uid, season)
      .then(list => { if (active) setUploaded((list || []).slice(0, 12)) })
      .catch(() => { if (active) setUploaded([]) })
    return () => { active = false }
  }, [uid, season])

  // Every bundled scene takes part in the rotation; the current season leads.
  const photos = useMemo(() => {
    const sameSeason = BUNDLED_PHOTOS.filter((photo) => photo.season === season)
    const rest = BUNDLED_PHOTOS.filter((photo) => photo.season !== season)
    const bundled = [...sameSeason, ...rest].map((photo) => ({ ...photo, src: publicAsset(photo.src) }))
    const seen = new Set()
    return [...uploaded, ...bundled].filter((photo) => {
      const key = photo.src || photo.url
      if (!key || seen.has(key)) return false
      seen.add(key)
      return true
    })
  }, [season, uploaded])

  useEffect(() => {
    if (photos.length < 2) return undefined
    const interval = setInterval(() => setSlideIdx(prev => (prev + 1) % photos.length), 8000)
    return () => clearInterval(interval)
  }, [photos.length])

  const activeIndex = photos.length ? slideIdx % photos.length : 0

  return (
    <div className="seasonal-bg-root" aria-hidden="true">
      {photos.map((photo, i) => (
        <div
          key={photo.id || photo.src || photo.url}
          className="seasonal-bg-slide"
          style={{
            opacity: i === activeIndex ? 1 : 0,
            transition: 'opacity 1.2s ease-in-out',
          }}
        >
          <img
            src={photo.src || photo.url}
            alt=""
            loading={i === activeIndex ? 'eager' : 'lazy'}
            className="seasonal-bg-img"
          />
        </div>
      ))}

      {photos.length === 0 && <div className={`seasonal-bg-fallback seasonal-bg-${season}`} />}

      {/* Dark glass overlay keeps the calendar legible over the photography */}
      <div className="seasonal-bg-overlay" />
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
// Weather (Temp, Humidity, Wind Gust, Precip, Past & Forecast)
// ─────────────────────────────────────────────────────────────────────────────
function useWeather() {
  const [current, setCurrent] = useState(null)
  const [weekly, setWeekly] = useState([])

  useEffect(() => {
    let alive = true
    Promise.all([fetchCurrentWeather(), fetchWeeklyWeather()])
      .then(([cur, wk]) => {
        if (!alive) return
        setCurrent(cur)
        setWeekly(wk)
      })
      .catch(() => {})
    return () => { alive = false }
  }, [])

  return { current, weekly }
}

function WeatherGlyph({ condition = '', size = 24 }) {
  const value = condition.toLowerCase()
  const Icon = /thunder|storm/.test(value) ? CloudLightning
    : /snow|flurr/.test(value) ? CloudSnow
      : /rain|drizzle/.test(value) ? CloudRain
        : /fog|mist/.test(value) ? CloudFog
          : /cloud|overcast/.test(value) ? (/partly|mostly clear/.test(value) ? CloudSunIcon : Cloud)
            : Sun
  return <Icon size={size} strokeWidth={1.6} aria-hidden="true" />
}

function WeatherWidget({ current, weekly = [] }) {
  const [tab, setTab] = useState('current') // 'current' | 'past' | 'forecast'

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
          <span className="cal-weather-hero-icon"><WeatherGlyph condition={current?.condition || 'Clear'} size={34} /></span>
        </div>
        <div className="cal-weather-hero-cond">
          {current?.condition || 'Clear'}
        </div>
      </div>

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
                <span className="cal-w-day-icon"><WeatherGlyph condition={d.condition} size={18} /></span>
                <span className="cal-w-day-temp">{d.tempMax}° / {d.tempMin}°</span>
                <span className="cal-w-day-extra"><Droplets size={12} aria-hidden="true" /> {d.humidity}% <Wind size={12} aria-hidden="true" /> {d.windGustKnots}kt</span>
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
                <span className="cal-w-day-icon"><WeatherGlyph condition={d.condition} size={18} /></span>
                <span className="cal-w-day-temp">{d.tempMax}° / {d.tempMin}°</span>
                <span className="cal-w-day-extra"><Droplets size={12} aria-hidden="true" /> {d.humidity}% <Wind size={12} aria-hidden="true" /> {d.windGustKnots}kt</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}

// Compact weather chip — sits in the calendar header; the full panel opens on demand.
function CompactWeather({ current, weekly = [] }) {
  const [open, setOpen] = useState(false)
  const [popoverPosition, setPopoverPosition] = useState(null)
  const wrapRef = useRef(null)
  const triggerRef = useRef(null)
  const popoverRef = useRef(null)

  const updatePopoverPosition = useCallback(() => {
    const rect = triggerRef.current?.getBoundingClientRect()
    if (!rect) return
    const width = Math.min(300, window.innerWidth - 32)
    const left = Math.max(16, Math.min(rect.right - width, window.innerWidth - width - 16))
    const estimatedHeight = popoverRef.current?.offsetHeight || 400
    const below = rect.bottom + 8
    const top = below + estimatedHeight <= window.innerHeight - 12
      ? below
      : Math.max(12, rect.top - estimatedHeight - 8)
    setPopoverPosition({ top, left })
  }, [])

  useEffect(() => {
    if (!open) return undefined
    function handlePointerDown(event) {
      if (
        !wrapRef.current?.contains(event.target) &&
        !popoverRef.current?.contains(event.target)
      ) setOpen(false)
    }
    function handleKeyDown(event) {
      if (event.key === 'Escape') setOpen(false)
    }
    function handleLayoutChange() { updatePopoverPosition() }
    document.addEventListener('pointerdown', handlePointerDown)
    document.addEventListener('keydown', handleKeyDown)
    window.addEventListener('resize', handleLayoutChange)
    window.addEventListener('scroll', handleLayoutChange, true)
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown)
      document.removeEventListener('keydown', handleKeyDown)
      window.removeEventListener('resize', handleLayoutChange)
      window.removeEventListener('scroll', handleLayoutChange, true)
    }
  }, [open, updatePopoverPosition])

  return (
    <div className="cal-weather-compact" ref={wrapRef}>
      <button
        ref={triggerRef}
        type="button"
        className={`cal-weather-chip ${open ? 'is-open' : ''}`}
        onClick={() => {
          if (!open) updatePopoverPosition()
          setOpen(prev => !prev)
        }}
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-controls="calendar-weather-popover"
        aria-label="Show weather details"
        title="Weather"
      >
        <span className="cal-weather-chip-icon"><WeatherGlyph condition={current?.condition || 'Clear'} size={19} /></span>
        <span className="cal-weather-chip-temp">{current?.temp != null ? `${current.temp}°` : '39°'}</span>
        <span className="cal-weather-chip-cond">{current?.condition || 'Clear'}</span>
      </button>

      {open && popoverPosition && createPortal(
        <div
          id="calendar-weather-popover"
          ref={popoverRef}
          className="cal-weather-popover"
          role="dialog"
          aria-label="Weather details"
          style={{ position: 'fixed', top: popoverPosition.top, left: popoverPosition.left, right: 'auto', zIndex: 1000 }}
        >
          <WeatherWidget current={current} weekly={weekly} />
        </div>,
        wrapRef.current?.closest('.cd-page') || document.body,
      )}
    </div>
  )
}

// ─────────────────────────────────────────────────────────────────────────────
// Sidebar mini month: Monday-first, dots on days that have events
// ─────────────────────────────────────────────────────────────────────────────
function SidebarMiniCal({ selectedDate, onSelect, currentDate, eventDates }) {
  const [viewDate, setViewDate] = useState(() => currentDate || new Date())

  // Follow the main calendar when it moves to another month
  useEffect(() => {
    if (!currentDate) return
    setViewDate((prev) => (
      prev.getFullYear() === currentDate.getFullYear() && prev.getMonth() === currentDate.getMonth() ? prev : currentDate
    ))
  }, [currentDate])

  const year = viewDate.getFullYear()
  const month = viewDate.getMonth()
  const today = toDateKey(new Date())

  const firstDay = new Date(year, month, 1).getDay()
  const daysInMonth = new Date(year, month + 1, 0).getDate()
  const startOffset = (firstDay + 6) % 7 // Monday first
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
      hasEvents: Boolean(eventDates?.has(key)),
      label: d.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' }),
    })
  }

  const monthLabel = viewDate.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })

  return (
    <section aria-label={monthLabel}>
      <div className="cd-mini-head">
        <h2 className="cd-mini-title">{monthLabel}</h2>
        <div className="cd-mini-nav">
          <button type="button" aria-label="Previous month" onClick={() => setViewDate(new Date(year, month - 1, 1))}>‹</button>
          <button type="button" aria-label="Next month" onClick={() => setViewDate(new Date(year, month + 1, 1))}>›</button>
        </div>
      </div>

      <div className="cd-mini-grid">
        {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((wd, i) => (
          <span key={i} className="cd-mini-wd" aria-hidden="true">{wd}</span>
        ))}
        {cells.map((c) => (
          <button
            key={c.key}
            type="button"
            aria-label={c.label}
            aria-current={c.isToday ? 'date' : undefined}
            className={[
              'cd-mini-day',
              c.isToday ? 'is-today' : '',
              c.isSel ? 'is-selected' : '',
              !c.inMonth ? 'is-other' : '',
            ].filter(Boolean).join(' ')}
            onClick={() => onSelect(c.key)}
          >
            {c.num}
            {c.hasEvents && <i aria-hidden="true" />}
          </button>
        ))}
      </div>
    </section>
  )
}

// ─────────────────────────────────────────────────────────────────────────────
// Main Schedule / Calendar View
// ─────────────────────────────────────────────────────────────────────────────
export default function ScheduleView() {
  const { user } = useAuth()
  const uid = user?.uid || user?.id
  const { current: weatherCurrent, weekly: weatherWeekly } = useWeather()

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
    const calendarError = params.get('calendarError')
    // Clean the URL immediately regardless of outcome
    if (calStatus) window.history.replaceState({}, '', window.location.pathname)

    if (calStatus === 'error') {
      const errorMessages = {
        access_denied: 'Google Calendar access was declined. Choose Allow to connect your calendar.',
        google_authorization_failed: 'Google could not authorize this calendar connection. Try again, or check the OAuth consent settings.',
        authorization_code_missing: 'Google returned without an authorization code. Start the connection again.',
        state_expired: 'The calendar connection expired before it finished. Start the connection again.',
        token_exchange_failed: 'Google returned an authorization code, but the server could not exchange it. Check the OAuth client secret and callback URL configuration.',
      }
      dispatchCalendar({ type: 'CONNECT_CANCELLED', message: errorMessages[calendarError] || 'Calendar connection failed. Start the connection again and share the exact error if it happens again.' })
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
  const [viewMode, setViewMode] = useState('week')
  const [selectedDate, setSelectedDate] = useState(null)
  const [taskSheetOpen, setTaskSheetOpen] = useState(false)
  const [searchQuery, setSearchQuery] = useState('')
  const [shownCalendars, setShownCalendars] = useState({
    classes: true, tasks: true, study: true, exams: true, other: true, holidays: true,
  })

  // Keeps the "now" line in the week grid moving
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 60000)
    return () => clearInterval(timer)
  }, [])

  function stepDate(direction) {
    setSelectedDate(null)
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
    const taskEvents = localTasks.filter(task => task?.id && (task.title || task.name)).map(task => {
      const rawDue = String(task.dueAt || '')
      const dateOnly = /^\d{4}-\d{2}-\d{2}$/.test(rawDue)
      const parsedDue = dateOnly
        ? new Date(`${rawDue}T12:00:00`)
        : new Date(rawDue)
      const parsedCreated = new Date(task.createdAt || '')
      const hasDueTime = Boolean(rawDue && !dateOnly && !Number.isNaN(parsedDue.getTime()))
      const day = !Number.isNaN(parsedDue.getTime())
        ? parsedDue
        : !Number.isNaN(parsedCreated.getTime())
          ? parsedCreated
          : new Date()
      const date = toDateKey(day)
      const duration = Math.max(15, Math.min(Number(task.durationMinutes) || 60, 12 * 60))
      const end = new Date(day.getTime() + duration * 60 * 1000)
      const timeSlot = hasDueTime
        ? `${day.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })} - ${end.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}`
        : ''
      return {
        id: `task-${task.id}`,
        taskId: task.id,
        title: task.title || task.name,
        notes: task.notes || task.description || '',
        type: 'task',
        source: 'task',
        date,
        ...(hasDueTime ? { start: day.toISOString(), end: end.toISOString() } : {}),
        allDay: !hasDueTime,
        timeSlot,
        priority: task.priority || 'medium',
        taskStatus: task.status || 'not_started',
        taskDueAt: task.dueAt || null,
        durationMinutes: Number(task.durationMinutes) || 60,
      }
    })
    return [...localEvents, ...gcalEvents.filter((e) => !setOfIds.has(e.id)), ...taskEvents, ...HOLIDAY_CALENDAR_EVENTS]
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

  // ── Month Cells computation (Monday-start) ──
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
      if (!shownCalendars[calendarKey(ev)]) return false
      if (searchQuery.trim() && !ev.title?.toLowerCase().includes(searchQuery.toLowerCase())) return false

      if (ev.date && ev.date === dateStr) return true
      if (ev.start && ev.start.startsWith(dateStr)) return true
      if (ev.day && ev.day.toLowerCase() === dayName.toLowerCase() && !ev.allDay) return true
      return false
    }).sort((a, b) => {
      const startMinute = event => {
        if (!event.start || event.allDay) return -1
        const date = new Date(event.start)
        return Number.isNaN(date.getTime()) ? 24 * 60 : date.getHours() * 60 + date.getMinutes()
      }
      return startMinute(a) - startMinute(b)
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
    if (event.source === 'holiday') return // holidays are read-only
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
      const editingTask = editingEvent?.source === 'task'
      let dueAt
      if (editingTask && !editingEvent.taskDueAt && formData.date === editingEvent.date) {
        // Leave genuinely undated tasks undated when only their details are edited.
      } else if (editingTask && editingEvent.allDay) {
        dueAt = formData.date
      } else if (editingTask && editingEvent.start) {
        const originalStart = new Date(editingEvent.start)
        if (!Number.isNaN(originalStart.getTime())) {
          const hours = pad(originalStart.getHours())
          const minutes = pad(originalStart.getMinutes())
          dueAt = new Date(`${formData.date}T${hours}:${minutes}:00`).toISOString()
        }
      }
      if (!dueAt && !(editingTask && !editingEvent.taskDueAt && formData.date === editingEvent.date)) {
        dueAt = new Date(`${formData.date}T23:59:00`).toISOString()
      }
      const payload = {
        title: formData.title.trim(),
        ...(dueAt ? { dueAt } : {}),
        durationMinutes: editingTask ? editingEvent.durationMinutes : 60,
        priority: taskPriority,
        status: editingTask
          ? ['done', 'completed'].includes(String(editingEvent.taskStatus || '').toLowerCase())
            ? 'done'
            : editingEvent.taskStatus
          : 'not_started',
        notes: formData.notes.trim() || null,
      }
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
        <div style={{ color: 'var(--muted)', fontSize: 14 }}>Connecting to Google Calendar…</div>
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

  // ── Derived values for rendering ──
  const headerMonthYear = currentDate.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })
  const activeDateKey = selectedDate || toDateKey(currentDate)
  const activeDayName = DAY_NAMES[new Date(`${activeDateKey}T12:00:00`).getDay()]

  const rangeTitle = viewMode === 'week' && weekCells.length
    ? (weekCells[0].date.getMonth() === weekCells[6].date.getMonth()
      ? weekCells[0].date.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })
      : `${weekCells[0].date.toLocaleDateString(undefined, { month: 'short' })} – ${weekCells[6].date.toLocaleDateString(undefined, { month: 'short', year: 'numeric' })}`)
    : viewMode === 'day'
      ? currentDate.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
      : headerMonthYear

  // Days that have at least one visible event, for the dots in the mini month
  const eventDates = new Set(
    allEvents
      .filter((ev) => shownCalendars[calendarKey(ev)])
      .map((ev) => ev.date || (ev.start ? ev.start.slice(0, 10) : ''))
      .filter(Boolean)
  )

  // Week grid: split each day into all-day and timed events, lay out overlaps, and size the hour range
  let weekData = null
  if (viewMode === 'week') {
    const days = weekCells.map((cell) => {
      const dayEvents = getEventsForCell(cell.dateString, cell.dayName)
      const allDay = []
      const timed = []
      dayEvents.forEach((ev) => {
        const span = eventSpan(ev)
        if (span) timed.push({ ev, ...span })
        else allDay.push(ev)
      })
      timed.sort((a, b) => a.startMin - b.startMin || a.endMin - b.endMin)
      return { cell, allDay, timed: layoutLanes(timed) }
    })
    let first = 7 * 60
    let last = 19 * 60
    days.forEach((day) => day.timed.forEach((t) => {
      first = Math.min(first, t.startMin)
      last = Math.max(last, t.endMin)
    }))
    weekData = { days, gridStart: Math.floor(first / 60), gridEnd: Math.min(24, Math.ceil(last / 60)) }
  }
  const nowMin = now.getHours() * 60 + now.getMinutes()

  const isComplete = (ev) => ['done', 'completed'].includes(String(ev.taskStatus || '').toLowerCase())

  return (
    <div className="cd-page" aria-label="Interactive Calendar">

      {/* Full-page seasonal background slideshow, kept behind the calendar */}
      <SeasonalBackground date={currentDate} />

      {/* ── Header: back, title, today, arrows, range, weather, search, view ── */}
      <header className="cd-header">
        <Link href="/" className="cd-icon-btn" aria-label="Back to Planner" title="Back to Planner">
          <ArrowLeft size={20} />
        </Link>
        <h1 className="cd-brand">Calendar</h1>
        <button type="button" className="cd-pill" onClick={() => { setCurrentDate(new Date()); setSelectedDate(null) }}>Today</button>
        <button type="button" className="cd-icon-btn" aria-label="Previous period" onClick={() => stepDate(-1)}><ChevronLeft size={20} /></button>
        <button type="button" className="cd-icon-btn" aria-label="Next period" onClick={() => stepDate(1)}><ChevronRight size={20} /></button>
        <h2 className="cd-range" aria-live="polite">{rangeTitle}</h2>

        <div className="cd-header-right">
          <CompactWeather current={weatherCurrent} weekly={weatherWeekly} />
          <label className="cd-search">
            <Search size={16} aria-hidden="true" />
            <input
              type="text"
              placeholder="Search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="cd-search-input"
              aria-label="Search events"
            />
          </label>
          <select
            className="cd-pill cd-view-select"
            aria-label="Calendar view"
            value={viewMode}
            onChange={(e) => setViewMode(e.target.value)}
          >
            <option value="day">Day</option>
            <option value="week">Week</option>
            <option value="month">Month</option>
          </select>
        </div>
      </header>

      <div className="cd-body">

        {/* ── Sidebar: new task, mini month, calendars, Google sync ── */}
        <aside className="cd-sidebar" aria-label="Calendar controls">
          <button type="button" className="cd-new-task" onClick={() => setTaskSheetOpen(true)}>
            <Plus size={18} aria-hidden="true" /> New task
          </button>
          <button type="button" className="cd-add-event" onClick={() => openCreateModal(activeDateKey, activeDayName)}>
            Add event
          </button>

          <SidebarMiniCal
            selectedDate={selectedDate}
            currentDate={currentDate}
            eventDates={eventDates}
            onSelect={(key) => {
              setSelectedDate(key)
              if (key) setCurrentDate(new Date(`${key}T12:00:00`))
            }}
          />

          <section aria-labelledby="cd-my-cals">
            <h2 id="cd-my-cals" className="cd-section-title">My calendars</h2>
            {MY_CALENDARS.map((cal) => (
              <label key={cal.key} className="cd-check">
                <input
                  type="checkbox"
                  checked={shownCalendars[cal.key]}
                  onChange={() => setShownCalendars((prev) => ({ ...prev, [cal.key]: !prev[cal.key] }))}
                  style={{ accentColor: cal.color }}
                />
                <span>{cal.label}</span>
              </label>
            ))}
          </section>

          <section aria-labelledby="cd-other-cals">
            <h2 id="cd-other-cals" className="cd-section-title">Other calendars</h2>
            {OTHER_CALENDARS.map((cal) => (
              <label key={cal.key} className="cd-check">
                <input
                  type="checkbox"
                  checked={shownCalendars[cal.key]}
                  onChange={() => setShownCalendars((prev) => ({ ...prev, [cal.key]: !prev[cal.key] }))}
                  style={{ accentColor: cal.color }}
                />
                <span>{cal.label}</span>
              </label>
            ))}
          </section>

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
                  aria-label="Sync events and colors"
                >
                  <RefreshCw size={13} className={syncing ? 'cal-spin' : ''} />
                </button>
                <button
                  type="button"
                  className="cal-gcal-icon-action"
                  onClick={handleSignOutGCal}
                  title="Sign out of Google Calendar"
                  aria-label="Sign out of Google Calendar"
                >
                  <LogOut size={13} />
                </button>
              </div>
              {calendarSyncError && <div className="calendar-sync-error" role="alert"><span>{calendarSyncError}</span><button type="button" onClick={handleRefreshGCal} disabled={syncing}>Retry</button></div>}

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

        {/* ── Main calendar area ── */}
        <main className="cd-main">

          {viewMode === 'week' && weekData && (
            <div className="cd-week" style={{ '--hour-px': `${HOUR_PX}px` }}>
              <div className="cd-week-head">
                <div />
                {weekData.days.map(({ cell }) => (
                  <div key={cell.dateString} className={`cd-dayhead${cell.isToday ? ' is-today' : ''}`}>
                    <span>{cell.weekdayShort}</span>
                    <b>{cell.dayNumber}</b>
                  </div>
                ))}
              </div>

              <div className="cd-allday">
                <span className="cd-allday-label">All day</span>
                {weekData.days.map(({ cell, allDay }) => (
                  <div key={cell.dateString} className="cd-allday-cell">
                    {allDay.map((ev) => ev.source === 'holiday' ? (
                      <span key={ev.id} className="cd-allday-chip cd-ev--holidays">{ev.title}</span>
                    ) : (
                      <button
                        key={ev.id}
                        type="button"
                        className={`cd-allday-chip cd-ev--${calendarKey(ev)}${isComplete(ev) ? ' is-complete' : ''}`}
                        onClick={() => openEditModal(ev)}
                      >
                        {ev.title}
                      </button>
                    ))}
                  </div>
                ))}
              </div>

              <div className="cd-grid-scroll">
                <div className="cd-grid" style={{ height: (weekData.gridEnd - weekData.gridStart) * HOUR_PX }}>
                  <div className="cd-hours" aria-hidden="true">
                    {Array.from({ length: weekData.gridEnd - weekData.gridStart - 1 }, (_, i) => weekData.gridStart + i + 1).map((hour) => (
                      <span key={hour} style={{ top: (hour - weekData.gridStart) * HOUR_PX }}>{`${pad(hour)}:00`}</span>
                    ))}
                  </div>

                  {weekData.days.map(({ cell, timed }) => (
                    <div
                      key={cell.dateString}
                      className={`cd-col${cell.isToday ? ' is-today' : ''}${cell.dateString === selectedDate ? ' is-selected' : ''}`}
                      onClick={() => { setSelectedDate(cell.dateString); setCurrentDate(cell.date) }}
                    >
                      {timed.map(({ ev, startMin, endMin, lane, laneCount }) => {
                        const top = (startMin - weekData.gridStart * 60) * HOUR_PX / 60
                        const height = Math.max(26, (endMin - startMin) * HOUR_PX / 60 - 2)
                        const custom = ev.colorId && calColors?.event?.[ev.colorId] ? getEventChipStyle(ev, calColors) : null
                        return (
                          <button
                            key={ev.id}
                            type="button"
                            className={`cd-ev cd-ev--${calendarKey(ev)}${isComplete(ev) ? ' is-complete' : ''}`}
                            style={{
                              top,
                              height,
                              left: `calc(${(lane * 100) / laneCount}% + 3px)`,
                              width: `calc(${100 / laneCount}% - 6px)`,
                              ...(custom ? { background: custom.background, color: custom.color } : null),
                            }}
                            onClick={(e) => { e.stopPropagation(); openEditModal(ev) }}
                            title={`${ev.title} (${ev.timeSlot || formatEventTime(ev)})`}
                          >
                            <span className="cd-ev-title">{ev.title}</span>
                            {height >= 44 && formatEventTime(ev) && <span className="cd-ev-time">{formatEventTime(ev)}</span>}
                          </button>
                        )
                      })}

                      {cell.isToday && nowMin >= weekData.gridStart * 60 && nowMin <= weekData.gridEnd * 60 && (
                        <div className="cd-now" style={{ top: (nowMin - weekData.gridStart * 60) * HOUR_PX / 60 }} aria-hidden="true" />
                      )}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {viewMode !== 'week' && (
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
                            setSelectedDate(cell.dateString)
                            setCurrentDate(cell.date)
                          }}
                        >
                          <div className="cal-untitled-cell-header">
                            <span className={`cal-untitled-cell-num ${cell.isToday ? 'today-badge' : ''}`}>
                              {cell.dayNumber}
                            </span>
                          </div>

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
                                  title={`${ev.title} (${ev.timeSlot || 'All day'})`}
                                >
                                  <div className="cal-chip-left">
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
          )}
        </main>
      </div>

      <NewTaskSheet
        open={taskSheetOpen}
        onClose={() => setTaskSheetOpen(false)}
        uid={uid}
        date={new Date(`${activeDateKey}T12:00:00`)}
        onCreated={(task) => { if (task) setLocalTasks((current) => [task, ...current.filter((item) => item.id !== task.id)]) }}
      />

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
                aria-label="Close"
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
