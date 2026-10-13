import { useEffect, useMemo, useState } from 'react'
import { useAuth } from '../AuthContext'
import { studyApi } from '../services/studyApi'
import { ArrowLeft, ArrowRight, CalendarPlus, Clock3, Pencil, Plus, Repeat2, Trash2, X } from 'lucide-react'
import './PlannerViews.css'

const EVENT_TYPES = [
  ['class', 'Class'], ['assignment', 'Assignment'], ['exam', 'Exam'], ['study_session', 'Study session'],
  ['lab', 'Lab'], ['club', 'Club activity'], ['personal', 'Personal'], ['break', 'Break'],
]
const pad = value => String(value).padStart(2, '0')
const dayKey = date => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
const localInput = date => `${dayKey(date)}T${pad(date.getHours())}:${pad(date.getMinutes())}`
const fromLocalInput = value => new Date(value).toISOString()
const startOfDay = date => new Date(date.getFullYear(), date.getMonth(), date.getDate())
const emptyForm = () => {
  const start = new Date()
  start.setMinutes(0, 0, 0)
  start.setHours(start.getHours() + 1)
  const end = new Date(start.getTime() + 60 * 60 * 1000)
  return { title: '', type: 'class', start: localInput(start), end: localInput(end), courseId: '', recurrenceRule: '' }
}

function expandWeekly(event, gridStart, gridEnd) {
  const first = new Date(event.start)
  const duration = new Date(event.end).getTime() - first.getTime()
  if (!event.recurrenceRule?.includes('FREQ=WEEKLY')) return [{ ...event, occurrenceStart: first, occurrenceEnd: new Date(event.end) }]
  const rows = []
  let occurrence = new Date(first)
  while (occurrence < gridStart) occurrence.setDate(occurrence.getDate() + 7)
  while (occurrence < gridEnd) {
    rows.push({ ...event, occurrenceStart: new Date(occurrence), occurrenceEnd: new Date(occurrence.getTime() + duration) })
    occurrence = new Date(occurrence.getTime() + 7 * 24 * 60 * 60 * 1000)
  }
  return rows
}

export default function CalendarView() {
  const { user } = useAuth()
  const uid = user?.uid || user?.id
  const [events, setEvents] = useState([])
  const [month, setMonth] = useState(() => new Date(new Date().getFullYear(), new Date().getMonth(), 1))
  const [selectedDay, setSelectedDay] = useState(dayKey(new Date()))
  const [form, setForm] = useState(emptyForm)
  const [editingId, setEditingId] = useState(null)
  const [formOpen, setFormOpen] = useState(false)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!uid) { setLoading(false); return }
    let active = true
    studyApi.getEvents(uid).then(data => { if (active) setEvents(data) })
      .catch(() => { if (active) setError('Your calendar could not be loaded.') })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [uid])

  const gridDays = useMemo(() => {
    const first = new Date(month.getFullYear(), month.getMonth(), 1)
    const mondayOffset = (first.getDay() + 6) % 7
    const start = new Date(first)
    start.setDate(first.getDate() - mondayOffset)
    return Array.from({ length: 42 }, (_, index) => {
      const date = new Date(start)
      date.setDate(start.getDate() + index)
      return date
    })
  }, [month])

  const displayedEvents = useMemo(() => {
    const gridStart = startOfDay(gridDays[0])
    const gridEnd = new Date(gridDays[41])
    gridEnd.setDate(gridEnd.getDate() + 1)
    return events.flatMap(event => expandWeekly(event, gridStart, gridEnd))
  }, [events, gridDays])

  const selectedEvents = displayedEvents
    .filter(event => dayKey(event.occurrenceStart) === selectedDay)
    .sort((a, b) => a.occurrenceStart - b.occurrenceStart)

  function openCreate() {
    const next = emptyForm()
    const [year, monthNum, day] = selectedDay.split('-').map(Number)
    const selected = new Date(year, monthNum - 1, day)
    const start = new Date(next.start)
    start.setFullYear(selected.getFullYear(), selected.getMonth(), selected.getDate())
    const end = new Date(next.end)
    end.setFullYear(selected.getFullYear(), selected.getMonth(), selected.getDate())
    setForm({ ...next, start: localInput(start), end: localInput(end) })
    setEditingId(null)
    setFormOpen(true)
    setError('')
  }

  function openEdit(event) {
    setForm({
      title: event.title,
      type: event.type || 'class',
      start: localInput(new Date(event.start)),
      end: localInput(new Date(event.end)),
      courseId: event.courseId || '',
      recurrenceRule: event.recurrenceRule || '',
    })
    setEditingId(event.id)
    setFormOpen(true)
    setError('')
  }

  async function submit(event) {
    event.preventDefault()
    if (new Date(form.end) <= new Date(form.start)) {
      setError('Choose an end time after the start time.')
      return
    }
    const payload = {
      title: form.title.trim(), type: form.type,
      start: fromLocalInput(form.start), end: fromLocalInput(form.end),
      courseId: form.courseId.trim() || null,
      recurrenceRule: form.recurrenceRule ? `FREQ=${form.recurrenceRule}` : null,
    }
    try {
      const saved = editingId ? await studyApi.updateEvent(uid, editingId, payload) : await studyApi.createEvent(uid, payload)
      setEvents(current => editingId ? current.map(item => item.id === editingId ? saved : item) : [...current, saved])
      setFormOpen(false)
      setEditingId(null)
    } catch (err) { setError(err.message || 'The event could not be saved.') }
  }

  async function removeEvent(id) {
    try {
      await studyApi.deleteEvent(uid, id)
      setEvents(current => current.filter(item => item.id !== id))
    } catch (err) { setError(err.message || 'The event could not be deleted.') }
  }

  function moveMonth(offset) {
    const next = new Date(month.getFullYear(), month.getMonth() + offset, 1)
    setMonth(next)
    setSelectedDay(dayKey(next))
  }

  return (
    <section className="view planner-view" aria-label="Student calendar">
      <header className="planner-heading">
        <div><p className="planner-eyebrow">YOUR SEMESTER, AT A GLANCE</p><h1>Calendar</h1><p className="planner-subtitle">Classes, deadlines, study time, and the breathing room between.</p></div>
        <button type="button" className="btn-primary planner-add" onClick={openCreate}><Plus size={17} /> Add event</button>
      </header>

      {error && <p className="planner-alert" role="alert">{error}</p>}

      <div className="calendar-layout">
        <section className="planner-panel month-panel" aria-label="Month calendar">
          <div className="month-toolbar">
            <div><h2>{month.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}</h2><p>Select a day to see what’s planned.</p></div>
            <div className="month-arrows">
              <button className="planner-icon-button" onClick={() => moveMonth(-1)} aria-label="Previous month"><ArrowLeft size={17} /></button>
              <button className="planner-icon-button" onClick={() => { setMonth(new Date(new Date().getFullYear(), new Date().getMonth(), 1)); setSelectedDay(dayKey(new Date())) }}>Today</button>
              <button className="planner-icon-button" onClick={() => moveMonth(1)} aria-label="Next month"><ArrowRight size={17} /></button>
            </div>
          </div>
          <div className="calendar-grid calendar-weekdays" aria-hidden="true">{['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map(day => <span key={day}>{day}</span>)}</div>
          <div className="calendar-grid calendar-days">
            {gridDays.map(date => {
              const key = dayKey(date)
              const count = displayedEvents.filter(item => dayKey(item.occurrenceStart) === key).length
              const today = key === dayKey(new Date())
              return <button key={key} className={`calendar-day${date.getMonth() !== month.getMonth() ? ' outside' : ''}${selectedDay === key ? ' selected' : ''}${today ? ' today' : ''}`} onClick={() => setSelectedDay(key)} aria-pressed={selectedDay === key}>
                <span>{date.getDate()}</span>{count > 0 && <i className="calendar-dot" aria-label={`${count} events`} />}
              </button>
            })}
          </div>
          <div className="calendar-legend"><span><i className="calendar-dot" /> Planned events</span><span><i className="calendar-today-dot" /> Today</span></div>
        </section>

        <aside className="planner-panel agenda-panel" aria-label="Selected day agenda">
          <div className="agenda-heading"><div><p className="planner-eyebrow">YOUR AGENDA</p><h2>{new Date(`${selectedDay}T12:00:00`).toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })}</h2></div><button className="planner-icon-button" onClick={openCreate} aria-label="Add event to this day"><CalendarPlus size={17} /></button></div>
          {loading ? <p className="planner-muted">Loading your calendar…</p> : selectedEvents.length === 0 ? <div className="planner-empty"><CalendarPlus size={24} /><strong>A little open space.</strong><span>No events on this day yet.</span><button type="button" className="planner-text-button" onClick={openCreate}>Add something</button></div> :
            <div className="agenda-list">{selectedEvents.map((event, index) => <article key={`${event.id}-${event.occurrenceStart.toISOString()}`} className="agenda-item" style={{ '--event-index': index }}>
              <div className="agenda-time"><Clock3 size={14} /><span>{event.occurrenceStart.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}</span></div>
              <div className="agenda-event"><span className={`event-type type-${event.type}`}>{EVENT_TYPES.find(([value]) => value === event.type)?.[1] || 'Event'}</span><h3>{event.title}</h3>{event.courseId && <p>{event.courseId}</p>}{event.recurrenceRule && <span className="recurrence-note"><Repeat2 size={12} /> Weekly</span>}</div>
              <div className="agenda-actions"><button className="planner-icon-button" onClick={() => openEdit(event)} aria-label={`Edit ${event.title}`}><Pencil size={14} /></button><button className="planner-icon-button danger" onClick={() => removeEvent(event.id)} aria-label={`Delete ${event.title}`}><Trash2 size={14} /></button></div>
            </article>)}</div>}
          <div className="agenda-footer">{events.length} event{events.length === 1 ? '' : 's'} in your calendar</div>
        </aside>
      </div>

      {formOpen && <div className="planner-modal-backdrop" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) setFormOpen(false) }}>
        <form className="planner-modal" onSubmit={submit} aria-label={editingId ? 'Edit event' : 'Add calendar event'}>
          <div className="planner-modal-heading"><div><p className="planner-eyebrow">MAKE A PLAN</p><h2>{editingId ? 'Edit event' : 'New event'}</h2></div><button type="button" className="planner-icon-button" onClick={() => setFormOpen(false)} aria-label="Close"><X size={18} /></button></div>
          <label className="planner-field planner-field-full">Title<input required maxLength={180} autoFocus value={form.title} onChange={e => setForm({ ...form, title: e.target.value })} placeholder="e.g. Chemistry lecture" /></label>
          <div className="planner-form-row"><label className="planner-field">Type<select value={form.type} onChange={e => setForm({ ...form, type: e.target.value })}>{EVENT_TYPES.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label><label className="planner-field">Course or category<input maxLength={100} value={form.courseId} onChange={e => setForm({ ...form, courseId: e.target.value })} placeholder="e.g. CHEM 201" /></label></div>
          <div className="planner-form-row"><label className="planner-field">Starts<input type="datetime-local" required value={form.start} onChange={e => setForm({ ...form, start: e.target.value })} /></label><label className="planner-field">Ends<input type="datetime-local" required value={form.end} onChange={e => setForm({ ...form, end: e.target.value })} /></label></div>
          <label className="planner-field">Repeats<select value={form.recurrenceRule ? 'WEEKLY' : ''} onChange={e => setForm({ ...form, recurrenceRule: e.target.value })}><option value="">Does not repeat</option><option value="WEEKLY">Every week</option></select></label>
          <div className="planner-modal-actions"><button type="button" className="btn-ghost" onClick={() => setFormOpen(false)}>Cancel</button><button type="submit" className="btn-primary">{editingId ? 'Save changes' : 'Add to calendar'}</button></div>
        </form>
      </div>}
    </section>
  )
}
