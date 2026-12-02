import { useEffect, useMemo, useState } from 'react'
import { Plus, Trash2 } from 'lucide-react'
import { useAuth } from '../../AuthContext'
import { studyApi } from '../../services/studyApi'

function formatDuration(minutes) {
  const m = Math.max(0, Math.round(Number(minutes) || 0))
  if (m < 60) return `${m} min`
  const hours = Math.floor(m / 60)
  const rest = m % 60
  return rest ? `${hours}h ${rest}m` : `${hours}h`
}

function formatDate(iso) {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ''
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
}

export default function StudyTrackerSection() {
  const { user } = useAuth()
  const userId = user?.uid || user?.id

  const [sessions, setSessions] = useState([])
  const [loading, setLoading] = useState(true)
  const [subject, setSubject] = useState('')
  const [minutes, setMinutes] = useState(30)
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (!userId) { setLoading(false); return undefined }
    let active = true
    studyApi.getSessions(userId).then(list => {
      if (!active) return
      setSessions(list || [])
      setLoading(false)
    })
    return () => { active = false }
  }, [userId])

  const weekMinutes = useMemo(() => {
    const now = new Date()
    const start = new Date(now)
    start.setHours(0, 0, 0, 0)
    start.setDate(now.getDate() - ((now.getDay() + 6) % 7))
    return sessions
      .filter(session => new Date(session.startedAt) >= start)
      .reduce((sum, session) => sum + (Number(session.minutes) || 0), 0)
  }, [sessions])

  const totalMinutes = useMemo(
    () => sessions.reduce((sum, session) => sum + (Number(session.minutes) || 0), 0),
    [sessions]
  )

  async function addSession(event) {
    event.preventDefault()
    setError('')
    const mins = Number(minutes)
    if (!subject.trim()) return setError('Add what you studied.')
    if (!Number.isFinite(mins) || mins < 1 || mins > 1440) return setError('Duration must be between 1 and 1440 minutes.')
    if (!userId) return setError('Your session has expired. Please sign in again.')

    setSaving(true)
    try {
      const created = await studyApi.addSession(userId, {
        subject: subject.trim(),
        minutes: mins,
        startedAt: new Date().toISOString(),
        source: 'manual',
      })
      setSessions(prev => [created, ...prev])
      setSubject('')
      setMinutes(30)
    } catch (requestError) {
      setError(requestError?.message || 'Could not save that session. Please try again.')
    } finally {
      setSaving(false)
    }
  }

  async function removeSession(id) {
    await studyApi.deleteSession(userId, id)
    setSessions(prev => prev.filter(session => session.id !== id))
  }

  return (
    <section className="settings-section-panel">
      <div className="grove-ui gu-stack">
        <header className="gu-stack" style={{ gap: 4 }}>
          <p className="gu-eyebrow">STUDY TRACKER</p>
          <h2 className="gu-section-title">Log your study time</h2>
          <p className="gu-subtitle">A quiet record of the hours you put in.</p>
        </header>

        <div className="gu-row-between">
          <div>
            <div className="gu-hint">This week</div>
            <div className="gu-hand" style={{ fontSize: '1.5rem' }}>{formatDuration(weekMinutes)}</div>
          </div>
          <div>
            <div className="gu-hint">All time</div>
            <div className="gu-hand" style={{ fontSize: '1.5rem' }}>{formatDuration(totalMinutes)}</div>
          </div>
        </div>

        <hr className="gu-divider" />

        <form className="gu-form" onSubmit={addSession} noValidate>
          <div className="gu-field">
            <label className="gu-label" htmlFor="tracker-subject">What did you study?<span className="gu-required" aria-hidden="true">*</span></label>
            <input
              id="tracker-subject"
              className="gu-input"
              value={subject}
              onChange={event => setSubject(event.target.value)}
              placeholder="e.g. Pharmacology — chapter 4"
              maxLength={120}
              required
            />
          </div>
          <div className="gu-field">
            <label className="gu-label" htmlFor="tracker-minutes">Duration (minutes)<span className="gu-required" aria-hidden="true">*</span></label>
            <input
              id="tracker-minutes"
              className="gu-input"
              type="number"
              min="1"
              max="1440"
              value={minutes}
              onChange={event => setMinutes(event.target.value)}
              required
            />
          </div>
          {error && <p className="gu-error" role="alert">{error}</p>}
          <button type="submit" className="gu-btn gu-btn-primary" disabled={saving}>
            <Plus size={16} aria-hidden="true" /> {saving ? 'Saving…' : 'Log session'}
          </button>
        </form>

        <hr className="gu-divider" />

        <div>
          <div className="gu-row-between" style={{ marginBottom: 6 }}>
            <h3 className="gu-hand" style={{ fontSize: '1.3rem' }}>Recent sessions</h3>
            <span className="gu-hint">{sessions.length} logged</span>
          </div>
          {loading ? (
            <p className="gu-empty">Loading…</p>
          ) : sessions.length === 0 ? (
            <p className="gu-empty">No sessions yet. Log your first study block above.</p>
          ) : (
            sessions.slice(0, 30).map(session => (
              <div className="gu-tracker-entry" key={session.id}>
                <div style={{ minWidth: 0 }}>
                  <div>{session.subject || 'General study'}</div>
                  <div className="gu-entry-meta">{formatDate(session.startedAt)} · {formatDuration(session.minutes)}</div>
                </div>
                <button
                  type="button"
                  className="gu-link"
                  onClick={() => removeSession(session.id)}
                  aria-label={`Delete session: ${session.subject || 'general study'}`}
                >
                  <Trash2 size={16} aria-hidden="true" />
                </button>
              </div>
            ))
          )}
        </div>
      </div>
    </section>
  )
}
