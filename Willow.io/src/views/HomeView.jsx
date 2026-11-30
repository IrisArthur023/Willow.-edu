import { useEffect, useMemo, useState } from 'react'
import { Link } from 'wouter'
import { ArrowDownRight, ArrowRight, ArrowUpRight, BookOpen, CalendarDays, Check, Clock3, Compass, Leaf, Sparkles, Sprout, Target, UsersRound, Search } from 'lucide-react'
import { useAuth } from '../AuthContext'
import { studyApi } from '../services/studyApi'
import { featureApi } from '../services/featureApi'
import { GroveWordmark } from '../components/GroveLogo'
import { eventDayKey, layoutEvents, toDateKey } from '../features/planner/dateTime'
import './HomeView.css'

export default function HomeView() {
  const { user } = useAuth()
  const uid = user?.uid || user?.id
  const [tasks, setTasks] = useState([])
  const [events, setEvents] = useState([])
  const today = useMemo(() => new Date(), [])
  const todayKey = toDateKey(today)
  const name = user?.displayName?.split(' ')[0] || user?.username || 'there'

  useEffect(() => {
    if (!uid) return
    let active = true
    Promise.all([studyApi.getTasks(uid), studyApi.getEvents(uid)]).then(([nextTasks, nextEvents]) => {
      if (!active) return
      setTasks(nextTasks || [])
      setEvents(nextEvents || [])
    }).catch(() => {})
    return () => { active = false }
  }, [uid])

  const openTasks = tasks.filter(task => !['done', 'completed'].includes(String(task.status || '').toLowerCase()))
    .sort((a, b) => String(a.dueAt || '').localeCompare(String(b.dueAt || ''))).slice(0, 3)
  const todaysEvents = events.filter(event => eventDayKey(event) === todayKey)
    .sort((a, b) => String(a.start || '').localeCompare(String(b.start || ''))).slice(0, 3)

  return (
    <div className="grove-home">
      <header className="grove-home-top">
        <Link href="/" className="grove-wordmark" aria-label="Grove home"><GroveWordmark className="grove-wordmark-art" /></Link>
        <span className="grove-tagline">Study, plan, grow.</span>
        <Link className="grove-profile-link" href="/settings/profile">Your space <ArrowUpRight size={15} /></Link>
      </header>

      <section className="grove-hero">
        <div className="grove-hero-copy">
          <p className="grove-eyebrow"><span /> A LITTLE ROOM TO GROW</p>
          <h1>Make space<br />for <em>what matters.</em></h1>
          <p className="grove-hero-sub">A calmer way to find your focus, make a plan, and move toward the future you want.</p>
          <div className="grove-hero-actions">
            <Link href="/calendar" className="grove-primary-link">Open your planner <ArrowRight size={17} /></Link>
            <span className="grove-date">{today.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })}</span>
          </div>
        </div>
        <div className="grove-orbit" aria-hidden="true">
          <div className="grove-orbit-ring grove-orbit-ring-one" /><div className="grove-orbit-ring grove-orbit-ring-two" />
          <div className="grove-orbit-core"><Sprout size={74} strokeWidth={1} /></div>
          <span className="grove-orbit-dot grove-dot-one" /><span className="grove-orbit-dot grove-dot-two" />
          <span className="grove-orbit-label">GROW AT YOUR PACE</span>
        </div>
        <span className="grove-hero-note">ONE DAY AT A TIME · ONE THING AT A TIME</span>
      </section>

      <section className="grove-home-body">
        <div className="grove-section-head">
          <div><p className="grove-eyebrow grove-eyebrow-dark"><span /> YOUR STARTING POINT</p><h2>Good things begin here.</h2></div>
          <p className="grove-greeting"><Sparkles size={16} /> You’ve got this, {name}.</p>
        </div>
        <div className="grove-home-grid">
          <article className="grove-card grove-day-card">
            <div className="grove-card-heading"><span className="grove-card-icon"><CalendarDays size={18} /></span><span className="grove-card-kicker">TODAY, IN VIEW</span><Link href="/schedule" aria-label="Open schedule"><ArrowUpRight size={17} /></Link></div>
            <h3>A day with room to breathe.</h3>
            {todaysEvents.length ? <ul className="grove-event-list">{todaysEvents.map((event, i) => <li key={event.id || `${event.title}-${i}`}><span className="grove-list-time">{event.timeSlot?.split(' - ')[0] || (event.start ? new Date(event.start).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : 'Today')}</span><span className="grove-list-title">{event.title || event.name || 'Scheduled event'}</span></li>)}</ul> : <p className="grove-card-copy">Your schedule is open. Add a class, a focus block, or a little time for yourself.</p>}
            <Link href="/schedule" className="grove-text-link">See your schedule <ArrowRight size={15} /></Link>
          </article>

          <article className="grove-card grove-tasks-card">
            <div className="grove-card-heading"><span className="grove-card-icon"><Target size={18} /></span><span className="grove-card-kicker">A FEW NEXT STEPS</span><Link href="/tasks" aria-label="Open tasks"><ArrowUpRight size={17} /></Link></div>
            <h3>Small steps add up.</h3>
            {openTasks.length ? <ul className="grove-task-list">{openTasks.map(task => <li key={task.id}><span className="grove-task-check"><Check size={12} /></span><span>{task.title || task.name || 'Untitled task'}</span></li>)}</ul> : <p className="grove-card-copy">Nothing pressing is waiting here. When you’re ready, choose one thing to begin.</p>}
            <Link href="/tasks" className="grove-text-link">Visit your planner <ArrowRight size={15} /></Link>
          </article>

          <article className="grove-card grove-focus-card">
            <div className="grove-card-heading"><span className="grove-card-icon"><Clock3 size={18} /></span><span className="grove-card-kicker">A MOMENT FOR YOU</span></div>
            <h3>Find your focus.</h3>
            <p className="grove-card-copy">Settle in for a quiet session. Your progress grows one focused minute at a time.</p>
            <Link href="/focus" className="grove-text-link">Start a focus session <ArrowRight size={15} /></Link>
            <div className="grove-focus-decoration"><Leaf size={70} strokeWidth={0.8} /></div>
          </article>

          <article className="grove-card grove-library-card">
            <div className="grove-card-heading"><span className="grove-card-icon"><BookOpen size={18} /></span><span className="grove-card-kicker">KEEP EXPLORING</span></div>
            <h3>Make learning yours.</h3>
            <p className="grove-card-copy">Your planner is ready when you are. Shape a study rhythm that feels like your own.</p>
            <Link href="/study" className="grove-text-link">Open study tools <ArrowRight size={15} /></Link>
            <ArrowDownRight className="grove-library-decoration" size={54} strokeWidth={0.8} />
          </article>
        </div>
        <DailyPlanner uid={uid} tasks={tasks} setTasks={setTasks} events={events} today={today} />
        <nav className="grove-discovery-links" aria-label="Explore Grove">
          <Link href="/encyclopedia"><Search size={16} /> Encyclopedia <ArrowUpRight size={14} /></Link>
          <Link href="/pods"><UsersRound size={16} /> Study pods <ArrowUpRight size={14} /></Link>
          <Link href="/career"><Compass size={16} /> Career readiness <ArrowUpRight size={14} /></Link>
        </nav>
        <footer className="grove-home-footer"><Compass size={15} /><span>There’s no one right pace. Keep finding yours.</span><span className="grove-footer-rule" /></footer>
      </section>
    </div>
  )
}

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']

function DailyPlanner({ uid, tasks, setTasks, events, today }) {
  const [selectedDate, setSelectedDate] = useState(today)
  const [month, setMonth] = useState(new Date(today.getFullYear(), today.getMonth(), 1))
  const [clockNow, setClockNow] = useState(new Date())
  const [notes, setNotes] = useState([])
  const [noteDraft, setNoteDraft] = useState('')
  const [habits, setHabits] = useState([])
  const [weekExtras, setWeekExtras] = useState([])
  const [goals, setGoals] = useState([])
  const [reflections, setReflections] = useState([])
  const [goalDraft, setGoalDraft] = useState('')
  const [reflectionAnswers, setReflectionAnswers] = useState(['', '', ''])
  const [savingReflection, setSavingReflection] = useState(false)
  const [savingNote, setSavingNote] = useState(false)
  const [plannerError, setPlannerError] = useState('')
  const [noteMessage, setNoteMessage] = useState('')

  useEffect(() => {
    const tick = window.setInterval(() => setClockNow(new Date()), 1000)
    return () => window.clearInterval(tick)
  }, [])

  useEffect(() => {
    if (!uid) return
    let active = true
    studyApi.getNotes(uid).then(value => { if (active) setNotes((value || []).slice(0, 3)) }).catch(() => {})
    featureApi.list(uid, 'habits').then(async value => {
      if (!active) return
      let list = value || []
      if (!list.length && featureApi.mockMode) {
        const defaults = ['Read for 20 minutes', 'Review a key idea', 'Take a mindful break']
        for (const title of defaults) await featureApi.create(uid, 'habits', { title, completedDates: [] })
        list = await featureApi.list(uid, 'habits')
      }
      if (active) setHabits(list)
    }).catch(() => {})
    Promise.all([
      featureApi.list(uid, 'applications'), featureApi.list(uid, 'flashcards'), studyApi.getPods(uid),
      featureApi.list(uid, 'portfolio'), featureApi.list(uid, 'skills'), featureApi.list(uid, 'goals'), featureApi.list(uid, 'reflections'),
    ]).then(([applications, cards, pods, portfolio, skills, nextGoals, nextReflections]) => {
      if (!active) return
      const extras = [
        ...(applications || []).filter(item => item.dueAt || item.followUpAt).map(item => ({ label: item.title, detail: item.dueAt || item.followUpAt, group: 'Career' })),
        ...(cards || []).filter(item => !item.nextReviewAt || new Date(item.nextReviewAt) <= new Date(Date.now() + 7 * 86400000)).map(item => ({ label: item.front, detail: 'Review card', group: 'Study' })),
        ...(pods || []).flatMap(pod => (pod.deadlines || []).map(item => ({ label: item.title, detail: item.dueAt, group: pod.name || 'Pod' }))),
        ...(portfolio || []).slice(0, 1).map(item => ({ label: item.title, detail: 'Portfolio', group: 'Career' })),
        ...(skills || []).slice(0, 1).map(item => ({ label: item.title, detail: item.status || 'Keep practising', group: 'Skills' })),
        ...(nextGoals || []).filter(item => item.dueAt).map(item => ({ label: item.title, detail: item.dueAt, group: 'Goal' })),
      ]
      setWeekExtras(extras.slice(0, 4))
      setGoals(nextGoals || [])
      setReflections(nextReflections || [])
    }).catch(() => {})
    return () => { active = false }
  }, [uid])

  const monthDays = useMemo(() => {
    const offset = (new Date(month.getFullYear(), month.getMonth(), 1).getDay() + 6) % 7
    const count = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate()
    return Array.from({ length: Math.ceil((offset + count) / 7) * 7 }, (_, index) => {
      const day = index - offset + 1
      return day < 1 ? new Date(month.getFullYear(), month.getMonth(), day) : day > count ? new Date(month.getFullYear(), month.getMonth() + 1, day - count) : new Date(month.getFullYear(), month.getMonth(), day)
    })
  }, [month])

  const dayEvents = useMemo(() => events.filter(event => eventDayKey(event) === toDateKey(selectedDate)), [events, selectedDate])
  const eventLanes = useMemo(() => layoutEvents(dayEvents), [dayEvents])
  const upcomingTasks = tasks.filter(task => !['done', 'completed'].includes(String(task.status || '').toLowerCase())).slice(0, 3)
  const selectedKey = toDateKey(selectedDate)
  const startOfWeek = new Date(selectedDate)
  startOfWeek.setDate(startOfWeek.getDate() - ((startOfWeek.getDay() + 6) % 7))
  const weekKeys = Array.from({ length: 7 }, (_, index) => { const day = new Date(startOfWeek); day.setDate(day.getDate() + index); return toDateKey(day) })
  const weekItems = [
    ...tasks.filter(task => task.dueAt && weekKeys.includes(String(task.dueAt).slice(0, 10)) && !['done', 'completed'].includes(String(task.status || '').toLowerCase())).map(task => ({ label: task.title || task.name, detail: task.dueAt, group: 'Planner' })),
    ...events.filter(event => weekKeys.includes(eventDayKey(event))).map(event => ({ label: event.title || event.name, detail: event.date || event.start, group: 'Calendar' })),
    ...weekExtras,
  ].slice(0, 6)

  async function toggleTask(task) {
    const done = !['done', 'completed'].includes(String(task.status || '').toLowerCase())
    setTasks(current => current.map(item => item.id === task.id ? { ...item, status: done ? 'done' : 'not_started' } : item))
    try { await studyApi.updateTask(uid, task.id, { status: done ? 'done' : 'not_started' }) }
    catch (error) { setTasks(current => current.map(item => item.id === task.id ? task : item)); setPlannerError(error.message || 'Could not update that task.') }
  }

  async function toggleHabit(habit) {
    const completedDates = new Set(habit.completedDates || [])
    const next = !completedDates.has(selectedKey)
    if (next) completedDates.add(selectedKey); else completedDates.delete(selectedKey)
    const previous = habits
    setHabits(current => current.map(item => item.id === habit.id ? { ...item, completedDates: [...completedDates] } : item))
    try { await featureApi.checkHabit(uid, habit.id, selectedKey, next) }
    catch (error) { setHabits(previous); setPlannerError(error.message || 'Could not save that habit check-in.') }
  }

  async function saveNote(event) {
    event.preventDefault()
    if (!noteDraft.trim()) return
    setSavingNote(true); setPlannerError('')
    try {
      const note = await studyApi.createNote(uid, { body: noteDraft.trim() })
      setNotes(current => [note, ...current].slice(0, 3)); setNoteDraft(''); setNoteMessage('Note saved.')
    } catch (error) { setPlannerError(error.message || 'Could not save your note.') }
    finally { setSavingNote(false) }
  }

  async function saveGoal(event) {
    event.preventDefault()
    if (!goalDraft.trim()) return
    try {
      const goal = await featureApi.create(uid, 'goals', { title: goalDraft.trim(), term: 'semester', status: 'active' })
      setGoals(current => [goal, ...current]); setGoalDraft('')
    } catch (error) { setPlannerError(error.message || 'Could not save your goal.') }
  }

  async function saveReflection(event) {
    event.preventDefault()
    if (reflectionAnswers.some(answer => !answer.trim())) return
    setSavingReflection(true); setPlannerError('')
    try {
      const weekOf = weekKeys[0]
      const reflection = await featureApi.create(uid, 'reflections', { weekOf, answers: reflectionAnswers.map(answer => answer.trim()) })
      setReflections(current => [reflection, ...current.filter(item => item.weekOf !== weekOf)])
      setReflectionAnswers(['', '', '']); setNoteMessage('Your weekly reflection is saved.')
    } catch (error) { setPlannerError(error.message || 'Could not save your reflection.') }
    finally { setSavingReflection(false) }
  }

  const isToday = selectedKey === toDateKey(clockNow)
  const nowMinutes = clockNow.getHours() * 60 + clockNow.getMinutes()

  return (
    <section className="grove-planner" aria-label="Your daily planner">
      <div className="grove-planner-heading"><div><p className="grove-eyebrow grove-eyebrow-dark"><span /> TODAY, WITH ROOM TO GROW</p><h2>Your day, your way.</h2></div><Link href="/calendar" className="grove-text-link">Full calendar <ArrowRight size={15} /></Link></div>
      {plannerError && <p className="feature-error" role="alert">{plannerError}</p>}
      <div className="grove-planner-primary">
        <article className="grove-planner-panel grove-month-panel"><div className="grove-panel-heading"><div><p className="grove-panel-kicker">YOUR MONTH</p><h3>{month.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}</h3></div><div className="grove-month-controls"><button type="button" aria-label="Previous month" onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() - 1, 1))}>‹</button><button type="button" aria-label="Next month" onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() + 1, 1))}>›</button></div></div><div className="grove-month-grid" role="grid" aria-label="Select a planner day">{WEEKDAYS.map(day => <span className="grove-weekday" key={day}>{day}</span>)}{monthDays.map(day => { const key = toDateKey(day); const activeMonth = day.getMonth() === month.getMonth(); const eventDay = events.some(event => eventDayKey(event) === key); return <button type="button" role="gridcell" key={key} className={`grove-month-day${activeMonth ? '' : ' outside'}${key === selectedKey ? ' selected' : ''}${key === toDateKey(today) ? ' today' : ''}`} aria-label={day.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })} aria-selected={key === selectedKey} onClick={() => { setSelectedDate(day); if (!activeMonth) setMonth(new Date(day.getFullYear(), day.getMonth(), 1)) }}><span>{day.getDate()}</span>{eventDay && <i aria-hidden="true" />}</button> })}</div><p className="grove-selected-date">Selected · {selectedDate.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })}</p></article>
        <article className="grove-planner-panel grove-timeline-panel"><div className="grove-panel-heading"><div><p className="grove-panel-kicker">YOUR SCHEDULE</p><h3>{selectedDate.toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric' })}</h3></div><Link href="/calendar" className="grove-panel-link" aria-label="Open full calendar"><ArrowUpRight size={17} /></Link></div><div className="grove-timeline"><div className="grove-hour-labels">{Array.from({ length: 17 }, (_, hour) => <span key={hour}>{new Date(2020, 0, 1, hour + 6).toLocaleTimeString([], { hour: 'numeric' })}</span>)}</div><div className="grove-time-track">{Array.from({ length: 17 }, (_, hour) => <i className="grove-time-rule" key={hour} style={{ top: `${hour * 60}px` }} />)}{isToday && nowMinutes >= 360 && nowMinutes <= 1320 && <div className="grove-now-line" style={{ top: `${nowMinutes - 360}px` }}><span>NOW</span></div>}{eventLanes.events.map(event => <div key={event.id || event.title} className={`grove-time-event grove-event-${event.type || 'class'}`} style={{ top: `${event.top}px`, height: `${event.height}px`, left: `calc(${event.leftPercent}% + 3px)`, width: `calc(${event.widthPercent}% - 6px)` }}><strong>{event.title || event.name || 'Scheduled event'}</strong><small>{event.timeSlot?.split(' - ')[0] || (event.start ? new Date(event.start).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : 'All day')}</small></div>)}</div></div>{dayEvents.length === 0 && <p className="grove-no-events">Nothing on the calendar yet. There’s room to plan a focus block.</p>}</article>
      </div>
      <div className="grove-planner-secondary">
        <article className="grove-planner-panel grove-priorities-panel"><div className="grove-panel-heading"><div><p className="grove-panel-kicker">THREE NEXT STEPS</p><h3>Top priorities</h3></div><Target size={17} /></div>{upcomingTasks.length ? <ul className="grove-priority-list">{upcomingTasks.map(task => <li key={task.id}><button type="button" className={`grove-priority-check${['done', 'completed'].includes(String(task.status || '').toLowerCase()) ? ' done' : ''}`} aria-label={`Mark ${task.title || task.name} ${task.status === 'done' ? 'incomplete' : 'complete'}`} aria-pressed={task.status === 'done'} onClick={() => toggleTask(task)}><Check size={12} /></button><span>{task.title || task.name}</span></li>)}</ul> : <p className="grove-card-copy">Your list is clear. Add a next step in your planner whenever you like.</p>}<Link href="/tasks" className="grove-text-link">All tasks <ArrowRight size={14} /></Link></article>
        <article className="grove-planner-panel grove-habits-panel"><div className="grove-panel-heading"><div><p className="grove-panel-kicker">WEEKLY RHYTHM</p><h3>Gentle habits</h3></div><Sparkles size={17} /></div>{habits.length ? <div className="grove-habits-grid"><span />{WEEKDAYS.map((day, index) => <span className="grove-habit-day" key={day}>{day[0]}</span>)}{habits.slice(0, 4).map(habit => <HabitRow key={habit.id} habit={habit} weekKeys={weekKeys} toggleHabit={toggleHabit} />)}</div> : <p className="grove-card-copy">A little routine can help. Habit tracking is ready to connect when your habits endpoint is enabled.</p>}</article>
        <article className="grove-planner-panel grove-clock-panel"><p className="grove-panel-kicker">A MOMENT IN TIME</p><div className="grove-clock-digits" aria-label={clockNow.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}>{clockNow.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</div><p>{clockNow.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })}</p><span className="grove-clock-sun">✳</span></article>
        <article className="grove-planner-panel grove-week-panel"><div className="grove-panel-heading"><div><p className="grove-panel-kicker">ACROSS YOUR GROVE</p><h3>This week</h3></div><Compass size={17} /></div>{weekItems.length ? <ul className="grove-week-list">{weekItems.map((item, index) => <li key={`${item.group}-${item.label}-${index}`}><small>{item.group}</small><span>{item.label}</span></li>)}</ul> : <p className="grove-card-copy">Study, calendar, career, and pod next steps will gather here as you add them.</p>}</article>
        <article className="grove-planner-panel grove-notes-panel"><div className="grove-panel-heading"><div><p className="grove-panel-kicker">A PLACE TO REMEMBER</p><h3>Notes</h3></div><BookOpen size={17} /></div>{notes.map(note => <p className="grove-note-item" key={note.id}>{note.title || note.snippet || note.body?.slice(0, 70)}</p>)}<form onSubmit={saveNote}><label className="sr-only" htmlFor="grove-note">Add a note</label><textarea id="grove-note" value={noteDraft} onChange={event => setNoteDraft(event.target.value)} rows={2} maxLength={1000} placeholder="Leave yourself a thought…" /><button type="submit" disabled={savingNote}>{savingNote ? 'Saving…' : 'Save note'} <ArrowRight size={14} /></button></form>{noteMessage && <p role="status" className="grove-note-message">{noteMessage}</p>}</article>
        <article className="grove-planner-panel grove-goals-panel"><div className="grove-panel-heading"><div><p className="grove-panel-kicker">SEMESTER, IN VIEW</p><h3>One thing to grow toward</h3></div><Sprout size={17} /></div>{goals.slice(0, 2).map(goal => <p className="grove-note-item" key={goal.id}>{goal.title}</p>)}<form onSubmit={saveGoal}><label className="sr-only" htmlFor="grove-goal">Add a semester goal</label><input id="grove-goal" value={goalDraft} onChange={event => setGoalDraft(event.target.value)} maxLength={160} placeholder="Add a semester goal…" /><button type="submit">Save goal <ArrowRight size={14} /></button></form></article>
        <article className="grove-planner-panel grove-reflection-panel"><div className="grove-panel-heading"><div><p className="grove-panel-kicker">A WEEKLY PAUSE</p><h3>Notice how you’re growing</h3></div><Sparkles size={17} /></div>{reflections.some(item => item.weekOf === weekKeys[0]) ? <p className="grove-card-copy">Your reflection for this week is saved. You can add another thought whenever you like.</p> : <form onSubmit={saveReflection}><label>What felt good this week?<textarea rows={2} value={reflectionAnswers[0]} onChange={event => setReflectionAnswers([event.target.value, reflectionAnswers[1], reflectionAnswers[2]])} /></label><label>What felt challenging?<textarea rows={2} value={reflectionAnswers[1]} onChange={event => setReflectionAnswers([reflectionAnswers[0], event.target.value, reflectionAnswers[2]])} /></label><label>What would you like to try next?<textarea rows={2} value={reflectionAnswers[2]} onChange={event => setReflectionAnswers([reflectionAnswers[0], reflectionAnswers[1], event.target.value])} /></label><button type="submit" disabled={savingReflection}>{savingReflection ? 'Saving…' : 'Save reflection'} <ArrowRight size={14} /></button></form>}</article>
      </div>
    </section>
  )
}

function HabitRow({ habit, weekKeys, toggleHabit }) {
  return <><span className="grove-habit-name">{habit.title}</span>{WEEKDAYS.map((day, index) => { const done = (habit.completedDates || []).includes(weekKeys[index]); return <button key={day} className={`grove-habit-check${done ? ' checked' : ''}`} type="button" aria-label={`${habit.title}: ${day}`} aria-pressed={done} onClick={() => toggleHabit(habit)}>{done ? <Check size={11} /> : null}</button> })}</>
}


