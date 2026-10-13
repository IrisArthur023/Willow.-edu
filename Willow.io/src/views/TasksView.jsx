import { useEffect, useMemo, useState } from 'react'
import { useAuth } from '../AuthContext'
import { studyApi } from '../services/studyApi'
import { Check, Circle, Clock3, ListTodo, Plus, Trash2 } from 'lucide-react'
import './PlannerViews.css'

const pad = value => String(value).padStart(2, '0')
const toLocalInput = value => {
  if (!value) return ''
  const date = new Date(value)
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`
}
const dueLabel = value => {
  if (!value) return 'No due date'
  const date = new Date(value)
  const now = new Date()
  const sameDay = date.toDateString() === now.toDateString()
  const tomorrow = new Date(now)
  tomorrow.setDate(now.getDate() + 1)
  if (sameDay) return `Today, ${date.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}`
  if (date.toDateString() === tomorrow.toDateString()) return `Tomorrow, ${date.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}`
  return date.toLocaleString(undefined, { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })
}

export default function TasksView() {
  const { user } = useAuth()
  const uid = user?.uid || user?.id
  const [tasks, setTasks] = useState([])
  const [events, setEvents] = useState([])
  const [filter, setFilter] = useState('all')
  const [loading, setLoading] = useState(true)
  const [formOpen, setFormOpen] = useState(false)
  const [error, setError] = useState('')
  const [form, setForm] = useState({ title: '', dueAt: '', effortEstimate: '', priority: 'medium', eventId: '' })

  useEffect(() => {
    if (!uid) { setLoading(false); return }
    let active = true
    Promise.all([studyApi.getTasks(uid), studyApi.getEvents(uid)])
      .then(([nextTasks, nextEvents]) => {
        if (!active) return
        setTasks(nextTasks)
        setEvents(nextEvents)
      })
      .catch(() => { if (active) setError('Your tasks could not be loaded.') })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [uid])

  const visibleTasks = useMemo(() => tasks.filter(task => filter === 'all' || task.status === filter)
    .sort((a, b) => {
      if (a.status === 'done' && b.status !== 'done') return 1
      if (b.status === 'done' && a.status !== 'done') return -1
      return (a.dueAt || '9999').localeCompare(b.dueAt || '9999')
    }), [tasks, filter])
  const openCount = tasks.filter(task => task.status !== 'done').length
  const doneCount = tasks.filter(task => task.status === 'done').length

  async function addTask(event) {
    event.preventDefault()
    setError('')
    const payload = {
      title: form.title.trim(),
      dueAt: form.dueAt ? new Date(form.dueAt).toISOString() : null,
      effortEstimate: form.effortEstimate ? Number(form.effortEstimate) : null,
      priority: form.priority,
      eventId: form.eventId || null,
      status: 'not_started',
      subtasks: [],
    }
    try {
      const task = await studyApi.createTask(uid, payload)
      setTasks(current => [...current, task])
      setForm({ title: '', dueAt: '', effortEstimate: '', priority: 'medium', eventId: '' })
      setFormOpen(false)
    } catch (err) { setError(err.message || 'The task could not be saved.') }
  }

  async function setStatus(task, status) {
    try {
      const updated = await studyApi.updateTask(uid, task.id, { status })
      setTasks(current => current.map(item => item.id === task.id ? updated : item))
    } catch (err) { setError(err.message || 'The task could not be updated.') }
  }

  async function removeTask(task) {
    try {
      await studyApi.deleteTask(uid, task.id)
      setTasks(current => current.filter(item => item.id !== task.id))
    } catch (err) { setError(err.message || 'The task could not be deleted.') }
  }

  return (
    <section className="view planner-view tasks-view" aria-label="Assignment and task manager">
      <header className="planner-heading">
        <div><p className="planner-eyebrow">A CLEAR NEXT STEP</p><h1>Tasks</h1><p className="planner-subtitle">Turn the big deadline into small, doable pieces.</p></div>
        <button type="button" className="btn-primary planner-add" onClick={() => { setFormOpen(open => !open); setError('') }}><Plus size={17} /> Add task</button>
      </header>

      <div className="task-summary-row">
        <div className="task-summary"><span>Still to do</span><strong>{openCount}</strong><small>one step at a time</small></div>
        <div className="task-summary"><span>Done this semester</span><strong>{doneCount}</strong><small>that’s progress</small></div>
        <div className="task-summary task-summary-note"><Clock3 size={18} /><span>Effort estimates help you make a plan that fits your week.</span></div>
      </div>

      {error && <p className="planner-alert" role="alert">{error}</p>}

      {formOpen && <form className="planner-panel task-form" onSubmit={addTask}>
        <div className="planner-modal-heading"><div><p className="planner-eyebrow">START SMALL</p><h2>New task</h2></div><button type="button" className="planner-icon-button" onClick={() => setFormOpen(false)} aria-label="Close form"><span aria-hidden="true">×</span></button></div>
        <label className="planner-field planner-field-full">What needs doing?<input required autoFocus maxLength={180} placeholder="e.g. Draft introduction for biology report" value={form.title} onChange={e => setForm({ ...form, title: e.target.value })} /></label>
        <div className="planner-form-row"><label className="planner-field">Due date and time<input type="datetime-local" value={form.dueAt} onChange={e => setForm({ ...form, dueAt: e.target.value })} /></label><label className="planner-field">Estimated effort (minutes)<input type="number" min="1" max="10000" placeholder="e.g. 90" value={form.effortEstimate} onChange={e => setForm({ ...form, effortEstimate: e.target.value })} /></label></div>
        <div className="planner-form-row"><label className="planner-field">Priority<select value={form.priority} onChange={e => setForm({ ...form, priority: e.target.value })}><option value="low">Low</option><option value="medium">Medium</option><option value="high">High</option></select></label><label className="planner-field">Related calendar event<select value={form.eventId} onChange={e => setForm({ ...form, eventId: e.target.value })}><option value="">None</option>{events.map(item => <option key={item.id} value={item.id}>{item.title}</option>)}</select></label></div>
        <div className="planner-modal-actions"><button type="button" className="btn-ghost" onClick={() => setFormOpen(false)}>Cancel</button><button type="submit" className="btn-primary">Save task</button></div>
      </form>}

      <section className="planner-panel task-list-panel">
        <div className="task-list-heading"><div><p className="planner-eyebrow">YOUR WORKLOAD</p><h2>Assignments & tasks</h2></div><label className="task-filter"><span className="sr-only">Filter tasks</span><select value={filter} onChange={e => setFilter(e.target.value)}><option value="all">All tasks</option><option value="not_started">Not started</option><option value="in_progress">In progress</option><option value="done">Completed</option></select></label></div>
        {loading ? <p className="planner-muted task-empty">Loading your tasks…</p> : visibleTasks.length === 0 ? <div className="planner-empty task-empty"><ListTodo size={25} /><strong>{filter === 'all' ? 'Nothing on your list yet.' : 'No tasks in this view.'}</strong><span>{filter === 'all' ? 'Add a deadline or one small step to get started.' : 'Try another filter, or enjoy the extra room.'}</span>{filter === 'all' && <button type="button" className="planner-text-button" onClick={() => setFormOpen(true)}>Create your first task</button>}</div> :
          <div className="task-list">{visibleTasks.map(task => {
            const related = events.find(event => event.id === task.eventId)
            return <article className={`task-row${task.status === 'done' ? ' task-done' : ''}`} key={task.id}>
              <button className={`task-check${task.status === 'done' ? ' checked' : ''}`} onClick={() => setStatus(task, task.status === 'done' ? 'not_started' : 'done')} aria-label={task.status === 'done' ? `Reopen ${task.title}` : `Complete ${task.title}`}>
                {task.status === 'done' ? <Check size={16} /> : <Circle size={18} />}
              </button>
              <div className="task-main"><h3>{task.title}</h3><div className="task-meta"><span className={`priority-label priority-${task.priority || 'medium'}`}>{task.priority || 'medium'} priority</span><span>{dueLabel(task.dueAt)}</span>{task.effortEstimate && <span>{task.effortEstimate >= 60 ? `${Math.floor(task.effortEstimate / 60)}h${task.effortEstimate % 60 ? ` ${task.effortEstimate % 60}m` : ''}` : `${task.effortEstimate} min`}</span>}{related && <span>↳ {related.title}</span>}</div></div>
              <label className="task-status-control"><span className="sr-only">Status for {task.title}</span><select value={task.status || 'not_started'} onChange={e => setStatus(task, e.target.value)}><option value="not_started">Not started</option><option value="in_progress">In progress</option><option value="done">Done</option></select></label>
              <button className="planner-icon-button danger task-delete" onClick={() => removeTask(task)} aria-label={`Delete ${task.title}`}><Trash2 size={15} /></button>
            </article>
          })}</div>}
        <div className="task-list-footer">{openCount} open · {doneCount} completed</div>
      </section>
    </section>
  )
}
