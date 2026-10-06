import { useState, useEffect, useRef } from 'react'
import { db } from '../Auth/firebase'
import { useAuth } from '../AuthContext'
import {
  collection,
  addDoc,
  serverTimestamp,
  query,
  orderBy,
  limit,
  onSnapshot,
  doc,
  updateDoc,
  increment,
} from 'firebase/firestore'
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
  const [remaining, setRemaining] = useState(TOTAL)
  const [running, setRunning] = useState(false)
  const [sessionId, setSessionId] = useState(null)
  const [recentSessions, setRecentSessions] = useState([])
  const intervalRef = useRef(null)
  const startTimeRef = useRef(null)
  const elapsedBeforePauseRef = useRef(0)

  // Load recent sessions
  useEffect(() => {
    if (!user) return
    const q = query(
      collection(db, 'users', user.uid, 'focusSessions'),
      orderBy('startedAt', 'desc'),
      limit(10)
    )
    const unsub = onSnapshot(q, snap => {
      setRecentSessions(snap.docs.map(d => ({ id: d.id, ...d.data() })))
    })
    return unsub
  }, [user])

  // Tick
  useEffect(() => {
    if (running) {
      intervalRef.current = setInterval(() => {
        const elapsed = elapsedBeforePauseRef.current + Math.floor((Date.now() - startTimeRef.current) / 1000)
        const left = Math.max(0, TOTAL - elapsed)
        setRemaining(left)
        if (left === 0) {
          clearInterval(intervalRef.current)
          setRunning(false)
          if (sessionId) finishSession(sessionId, TOTAL)
        }
      }, 500)
    } else {
      clearInterval(intervalRef.current)
    }
    return () => clearInterval(intervalRef.current)
  }, [running, sessionId])

  async function startSession() {
    const elapsed = elapsedBeforePauseRef.current
    if (elapsed === 0) {
      // Brand new session
      const ref = await addDoc(collection(db, 'users', user.uid, 'focusSessions'), {
        startedAt: serverTimestamp(),
        duration: null,
        completed: false,
      })
      setSessionId(ref.id)
    }
    startTimeRef.current = Date.now()
    setRunning(true)
  }

  function pauseSession() {
    elapsedBeforePauseRef.current += Math.floor((Date.now() - startTimeRef.current) / 1000)
    setRunning(false)
  }

  async function resetSession() {
    clearInterval(intervalRef.current)
    const elapsed = elapsedBeforePauseRef.current + (running ? Math.floor((Date.now() - startTimeRef.current) / 1000) : 0)
    if (sessionId && elapsed > 60) {
      await finishSession(sessionId, elapsed)
    }
    setRunning(false)
    setRemaining(TOTAL)
    setSessionId(null)
    elapsedBeforePauseRef.current = 0
    startTimeRef.current = null
  }

  async function finishSession(id, elapsed) {
    try {
      await updateDoc(doc(db, 'users', user.uid, 'focusSessions', id), {
        duration: elapsed,
        completed: elapsed >= TOTAL,
        endedAt: serverTimestamp(),
      })
    } catch (_) { }
  }

  const pct = ((TOTAL - remaining) / TOTAL) * 100
  const elapsed = TOTAL - remaining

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
            <span className="timer-label">{running ? 'in session' : elapsed > 0 ? 'paused' : '4-hour focus'}</span>
          </div>
        </div>

        <div className="timer-controls">
          <button
            id="focus-toggle"
            className="btn-primary btn-large"
            onClick={running ? pauseSession : startSession}
          >
            {running ? <><Pause size={18} /> Pause</> : elapsed > 0 ? <><Play size={18} /> Resume</> : <><Play size={18} /> Start session</>}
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
