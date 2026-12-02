import { useEffect, useRef, useState } from 'react'
import { X } from 'lucide-react'
import { studyApi } from '../../services/studyApi'
import './NewTaskSheet.css'

const DURATIONS = [15, 30, 45, 60, 90, 120]

export function countWords(text) {
  return String(text || '').trim().split(/\s+/).filter(Boolean).length
}

export default function NewTaskSheet({ open, onClose, uid, date, onCreated }) {
  const [title, setTitle] = useState('')
  const [mission, setMission] = useState('')
  const [notify, setNotify] = useState(false)
  const [startTime, setStartTime] = useState('09:00')
  const [duration, setDuration] = useState('45')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const titleRef = useRef(null)
  const sheetRef = useRef(null)

  useEffect(() => {
    if (open) {
      setError('')
      titleRef.current?.focus()
      document.body.style.overflow = 'hidden'
    } else {
      document.body.style.overflow = ''
    }
    return () => { document.body.style.overflow = '' }
  }, [open])

  useEffect(() => {
    if (!open) return undefined
    function handleKeyDown(event) {
      if (event.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', handleKeyDown)
    return () => document.removeEventListener('keydown', handleKeyDown)
  }, [open, onClose])

  if (!open) return null

  const missionWords = countWords(mission)

  async function submit(event) {
    event.preventDefault()
    setError('')
    if (!title.trim()) return setError('Add a title for what is on today.')
    if (missionWords < 10 || missionWords > 50) {
      return setError('Describe your mission in 10 to 50 words.')
    }
    if (!uid) return setError('Your session has expired. Please sign in again.')

    const day = date || new Date()
    const pad = (n) => String(n).padStart(2, '0')
    const dayKey = `${day.getFullYear()}-${pad(day.getMonth() + 1)}-${pad(day.getDate())}`
    const dueAt = `${dayKey}T${startTime || '09:00'}:00`

    setSaving(true)
    try {
      const task = await studyApi.createTask(uid, {
        title: title.trim(),
        notes: mission.trim(),
        dueAt,
        durationMinutes: Number(duration) || 45,
        notify: Boolean(notify),
        type: 'study',
      })
      setTitle(''); setMission(''); setNotify(false); setStartTime('09:00'); setDuration('45')
      onCreated?.(task)
      onClose()
    } catch (requestError) {
      setError(requestError?.message || 'Could not add that task. Please try again.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="grove-ui nts-root" role="presentation" onClick={event => { if (event.target === event.currentTarget) onClose() }}>
      <div className="nts-overlay" aria-hidden="true" />
      <section
        className="nts-sheet"
        role="dialog"
        aria-modal="true"
        aria-labelledby="nts-title"
        ref={sheetRef}
      >
        <header className="nts-head">
          <h2 id="nts-title" className="gu-hand nts-title">New task</h2>
          <button type="button" className="nts-close" onClick={onClose} aria-label="Close new task form">
            <X size={18} aria-hidden="true" />
          </button>
        </header>

        <form className="nts-form" onSubmit={submit} noValidate>
          <div className="gu-field">
            <label className="gu-label" htmlFor="nts-title-input">What is on for today?<span className="gu-required" aria-hidden="true">*</span></label>
            <input
              id="nts-title-input"
              ref={titleRef}
              className="gu-input"
              value={title}
              onChange={event => setTitle(event.target.value)}
              placeholder="Anatomy revision"
              maxLength={160}
              autoComplete="off"
            />
          </div>

          <div className="gu-field">
            <label className="gu-label" htmlFor="nts-mission">Describe your mission<span className="gu-required" aria-hidden="true">*</span></label>
            <textarea
              id="nts-mission"
              className="gu-textarea"
              rows={4}
              value={mission}
              onChange={event => setMission(event.target.value)}
              placeholder="Finish the upper limb chapter, redo the nerve diagrams from memory…"
              maxLength={600}
              aria-describedby="nts-counter"
            />
            <p className={`gu-counter${missionWords > 50 ? ' is-invalid' : ''}`} id="nts-counter" aria-live="polite">
              {missionWords} of 50 words
            </p>
          </div>

          <div className="gu-switch-row">
            <label className="gu-label" htmlFor="nts-notify" style={{ margin: 0 }}>Notify me</label>
            <button
              id="nts-notify"
              type="button"
              role="switch"
              aria-checked={notify}
              className="gu-switch"
              onClick={() => setNotify(prev => !prev)}
            >
              <span className="gu-visually-hidden">
                {notify ? 'Notifications on' : 'Notifications off'}
              </span>
            </button>
          </div>

          <div className="nts-time-row">
            <div className="gu-field">
              <label className="gu-label" htmlFor="nts-start">Start time</label>
              <input
                id="nts-start"
                className="gu-input"
                type="time"
                value={startTime}
                onChange={event => setStartTime(event.target.value)}
              />
            </div>
            <div className="gu-field">
              <label className="gu-label" htmlFor="nts-duration">Duration</label>
              <select
                id="nts-duration"
                className="gu-select"
                value={duration}
                onChange={event => setDuration(event.target.value)}
              >
                {DURATIONS.map(mins => (
                  <option key={mins} value={mins}>{mins} minutes</option>
                ))}
              </select>
            </div>
          </div>

          {error && <p className="gu-error" role="alert" aria-live="assertive">{error}</p>}

          <button type="submit" className="gu-btn gu-btn-primary gu-btn-block" disabled={saving}>
            {saving ? 'Adding…' : 'Add task'}
          </button>
        </form>
      </section>
    </div>
  )
}
