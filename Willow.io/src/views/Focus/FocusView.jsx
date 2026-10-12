import { useState, useEffect, useRef } from 'react'
import { useAuth } from '../../AuthContext'
import { studyApi } from '../../services/studyApi'
import {
  Play, Pause, RotateCcw, Timer, BarChart2, Flame, Clock
} from 'lucide-react'

const TOTAL = 4 * 60 * 60 // 4 hours in seconds

function fmt(secs) {
  const h = Math.floor(secs / 3600)
  const m = Math.floor((secs % 3600) / 60)
  const s = secs % 60
  if (h > 0) return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
  return `${m}:${String(s).padStart(2, '0')}`
}

export default function FocusView() {
  const { user } = useAuth()
  // One place to resolve the user id, instead of mixing user.uid and user.id
  const uid = user?.uid || user?.id

  const [remaining, setRemaining] = useState(TOTAL)
  const [running, setRunning] = useState(false)
  const [recentSessions, setRecentSessions] = useState([])

  const startTimeRef = useRef(null)
  const elapsedBeforePauseRef = useRef(0)
  // Load recent timer sessions from the backend session log.
  useEffect(() => {
    if (!uid) return
    let active = true
    studyApi.getSessions(uid).then(sessions => {
      if (!active) return
      const timerSessions = sessions
        .filter(session => session.source === 'timer')
        .sort((a, b) => new Date(b.startedAt) - new Date(a.startedAt))
        .slice(0, 10)
        .map(session => ({
          ...session,
          duration: (Number(session.minutes) || 0) * 60,
          completed: (Number(session.minutes) || 0) >= TOTAL / 60,
        }))
      setRecentSessions(timerSessions)
    }).catch(err => console.error('Failed to load focus sessions:', err))
    return () => { active = false }
  }, [uid])

  // Tick: derive remaining time from timestamps, so throttled tabs can't drift
  useEffect(() => {
    if (!running) return

    function tick() {
      const elapsed = elapsedBeforePauseRef.current + Math.floor((Date.now() - startTimeRef.current) / 1000)
      const left = Math.max(0, TOTAL - elapsed)
      setRemaining(left)

      if (left === 0) {
        clearInterval(id)
        setRunning(false)
        elapsedBeforePauseRef.current = TOTAL
        finishSession(TOTAL)
      }
    }

    const id = setInterval(tick, 500)
    tick() // update the display immediately instead of waiting for the first interval
    return () => clearInterval(id)
  }, [running, uid])

  function startSession() {
    startTimeRef.current = Date.now()
    setRunning(true)
  }

  function pauseSession() {
    elapsedBeforePauseRef.current += Math.floor((Date.now() - startTimeRef.current) / 1000)
    setRunning(false)
  }

  // Clears all timer state without saving anything
  function clearSession() {
    setRunning(false)
    setRemaining(TOTAL)
    elapsedBeforePauseRef.current = 0
    startTimeRef.current = null
  }

  function resetSession() {
    const elapsed = elapsedBeforePauseRef.current + (running ? Math.floor((Date.now() - startTimeRef.current) / 1000) : 0)
    // Only save sessions that ran for more than a minute.
    if (elapsed > 60) finishSession(elapsed)
    clearSession()
  }

  function handlePrimary() {
    if (running) {
      pauseSession()
      return
    }
    // A finished timer sits at 0:00. Start from a clean slate rather than "resuming" it.
    if (remaining === 0) clearSession()
    startSession()
  }

  async function finishSession(elapsed) {
    const mins = Math.max(1, Math.round(elapsed / 60))

    try {
      if (uid) {
        const session = await studyApi.addSession(uid, {
          startedAt: new Date(Date.now() - elapsed * 1000).toISOString(),
          minutes: mins,
          subject: 'Focus Session',
          source: 'timer'
        })
        setRecentSessions(prev => [{
          ...session,
          duration: mins * 60,
          completed: mins >= TOTAL / 60,
        }, ...prev].slice(0, 10))
      }
    } catch (err) {
      console.error('Could not log study session:', err)
    }
  }

  const pct = ((TOTAL - remaining) / TOTAL) * 100
  const elapsed = TOTAL - remaining
  const done = remaining === 0

  // Stats
  const totalMinutes = recentSessions.reduce((a, s) => a + (s.duration || 0), 0) / 60
  const completedCount = recentSessions.filter(s => s.completed).length
  const streak = getStreak(recentSessions)

  return (
    <div className="view focus-view">
      {/* Hero timer */}
      <div className="timer-section">
        <div className="timer-ring-wrapper">
          <svg className="timer-ring" viewBox="0 0 220 220" aria-hidden="true">
            <circle cx="110" cy="110" r="96" className="ring-track" />
            <circle
              cx="110" cy="110" r="96"
              className="ring-fill"
              strokeDasharray={`${2 * Math.PI * 96}`}
              strokeDashoffset={`${2 * Math.PI * 96 * (1 - pct / 100)}`}
            />
          </svg>
          <div className="timer-center" role="timer" aria-live="off" aria-label={`${fmt(remaining)} remaining`}>
            <span className="timer-digits">{fmt(remaining)}</span>
            <span className="timer-label">
              {running ? 'in session' : done ? 'complete' : elapsed > 0 ? 'paused' : '4-hour focus'}
            </span>
          </div>
        </div>

        <div className="timer-controls">
          <button
            id="focus-toggle"
            className="btn-primary btn-large"
            onClick={handlePrimary}
          >
            {running
              ? <><Pause size={18} /> Pause</>
              : done
                ? <><Play size={18} /> Start new session</>
                : elapsed > 0
                  ? <><Play size={18} /> Resume</>
                  : <><Play size={18} /> Start session</>}
          </button>
          <button
            id="focus-reset"
            className="btn-ghost"
            onClick={resetSession}
            disabled={elapsed === 0}
            aria-label="Reset timer"
          >
            <RotateCcw size={16} />
          </button>
        </div>
      </div>

      {/* Stats row */}
      <div className="stats-row">
        <div className="stat-card">
          <Clock size={18} className="stat-icon" />
          <span className="stat-value">{Math.round(totalMinutes)}<small>min</small></span>
          <span className="stat-name">This week</span>
        </div>
        <div className="stat-card">
          <BarChart2 size={18} className="stat-icon" />
          <span className="stat-value">{completedCount}</span>
          <span className="stat-name">Full sessions</span>
        </div>
        <div className="stat-card">
          <Flame size={18} className="stat-icon" />
          <span className="stat-value">{streak}</span>
          <span className="stat-name">Day streak</span>
        </div>
      </div>

      {/* Recent sessions */}
      {recentSessions.length > 0 && (
        <div className="sessions-list">
          <h2>Recent sessions</h2>
          <div className="session-items">
            {recentSessions.map(s => (
              <div key={s.id} className={`session-item ${s.completed ? 'completed' : ''}`}>
                <div className="session-left">
                  <Timer size={14} />
                  <span className="session-date">{formatDate(s.startedAt)}</span>
                </div>
                <div className="session-right">
                  <span className="session-dur">{s.duration ? fmt(s.duration) : '—'}</span>
                  {s.completed && <span className="session-badge">Complete</span>}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}

function formatDate(ts) {
  if (!ts) return ''
  const d = ts.toDate ? ts.toDate() : new Date(ts)
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })
}

function getStreak(sessions) {
  if (!sessions.length) return 0
  const days = new Set(sessions.map(s => {
    if (!s.startedAt) return null
    const d = s.startedAt.toDate ? s.startedAt.toDate() : new Date(s.startedAt)
    return d.toDateString()
  }).filter(Boolean))
  let streak = 0
  const today = new Date()
  for (let i = 0; i < 30; i++) {
    const d = new Date(today)
    d.setDate(d.getDate() - i)
    if (days.has(d.toDateString())) streak++
    else if (i > 0) break
  }
  return streak
}
