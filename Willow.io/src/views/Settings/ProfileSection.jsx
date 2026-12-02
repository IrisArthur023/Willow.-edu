import React, { useState, useEffect, useRef } from 'react'
import { useAuth } from '../../AuthContext'
import { studyApi } from '../../services/studyApi'
import Avatar from '../../components/Avatar'
import { Save, Check, Camera, Trash2, LogOut, Upload } from 'lucide-react'
import './ProfileSection.css'

const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
const CURRENCIES = [
  { code: 'USD', symbol: '$', name: 'US Dollar' },
  { code: 'GBP', symbol: '£', name: 'British Pound' },
  { code: 'EUR', symbol: '€', name: 'Euro' },
  { code: 'CAD', symbol: 'CA$', name: 'Canadian Dollar' },
  { code: 'AUD', symbol: 'AU$', name: 'Australian Dollar' },
  { code: 'NGN', symbol: '₦', name: 'Nigerian Naira' },
  { code: 'INR', symbol: '₹', name: 'Indian Rupee' },
  { code: 'KES', symbol: 'KSh', name: 'Kenyan Shilling' },
  { code: 'ZAR', symbol: 'R', name: 'South African Rand' },
]

function activityDate(item, fallbackField) {
  const value = item?.createdAt || item?.updatedAt || item?.searchedAt || item?.timestamp || item?.date || item?.[fallbackField]
  if (!value) return ''
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)) return value
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

function localDayKey(date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

function ProfileActivity({ tasks, sessions, searches }) {
  const today = new Date()
  today.setHours(12, 0, 0, 0)
  const todayKey = localDayKey(today)
  const start = new Date(today)
  start.setDate(today.getDate() - ((today.getDay() + 6) % 7) - 15 * 7)
  const counts = new Map()
  const addActivity = (item, field) => {
    const key = activityDate(item, field)
    if (key && key <= todayKey) counts.set(key, (counts.get(key) || 0) + 1)
  }
  tasks.forEach(item => addActivity(item, 'dueAt'))
  sessions.forEach(item => addActivity(item, 'startedAt'))
  searches.forEach(item => addActivity(item, 'createdAt'))
  const weeks = Array.from({ length: 16 }, (_, weekIndex) => {
    const days = Array.from({ length: 7 }, (_, dayIndex) => {
      const date = new Date(start)
      date.setDate(start.getDate() + weekIndex * 7 + dayIndex)
      const key = localDayKey(date)
      const count = counts.get(key) || 0
      return { date, key, count, isToday: key === localDayKey(today) }
    })
    const prev = weekIndex ? new Date(start.getFullYear(), start.getMonth(), start.getDate() + (weekIndex - 1) * 7) : null
    const monthLabel = !prev || prev.getMonth() !== days[0].date.getMonth()
      ? days[0].date.toLocaleDateString(undefined, { month: 'short' })
      : ''
    return { days, monthLabel }
  })
  const visibleDays = new Set(weeks.flatMap(week => week.days.map(day => day.key)))
  const activeDays = [...counts.entries()].filter(([key, count]) => count > 0 && visibleDays.has(key)).length

  return (
    <section className="profile-activity settings-block" aria-labelledby="profile-activity-title">
      <h3 id="profile-activity-title">Your activity</h3>
      <div className="profile-activity-summary"><strong>{activeDays}</strong><span>days with activity in the last 16 weeks</span></div>
      <div className="profile-heatmap-wrap">
        <div className="profile-heatmap-months" aria-hidden="true"><span />{weeks.map((week, index) => <span key={index}>{week.monthLabel}</span>)}</div>
        <div className="profile-heatmap" role="group" aria-label="Daily activity over the last 16 weeks">
          <div className="profile-heatmap-weekdays" aria-hidden="true">{['M', '', 'W', '', 'F', '', ''].map((day, index) => <span key={index}>{day}</span>)}</div>
          {weeks.map((week, index) => <div className="profile-heatmap-week" key={index}>{week.days.map(day => <span key={day.key} role="img" className={`profile-heatmap-day level-${Math.min(day.count, 4)}${day.isToday ? ' is-today' : ''}`} title={`${day.date.toLocaleDateString()}: ${day.count} ${day.count === 1 ? 'activity' : 'activities'}`} aria-label={`${day.date.toLocaleDateString()}: ${day.count} ${day.count === 1 ? 'activity' : 'activities'}`} />)}</div>)}
        </div>
      </div>
      <div className="profile-activity-legend"><span>Less</span>{[0, 1, 2, 3, 4].map(level => <i className={`level-${level}`} key={level} />)}<span>More</span></div>
      <div className="profile-activity-stats">
        <div><strong>{tasks.length}</strong><span>tasks added</span></div>
        <div><strong>{sessions.length}</strong><span>study sessions</span></div>
        <div><strong>{searches.length}</strong><span>searches</span></div>
      </div>
      <p className="profile-activity-note">Each square is a day. It counts tasks you add, study sessions you log and topics you research. Resting is fine.</p>
    </section>
  )
}

export default function ProfileSection() {
  const { user, updateAvatar, logout } = useAuth()
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [savedMsg, setSavedMsg] = useState('')
  const [saveError, setSaveError] = useState('')
  const [avatarError, setAvatarError] = useState('')
  const fileInputRef = useRef(null)

  const [course, setCourse]                     = useState('')
  const [level, setLevel]                       = useState('university_yr1')
  const [examDate, setExamDate]                 = useState('')
  const [selectedDays, setSelectedDays]         = useState(['Mon','Tue','Wed','Thu','Fri'])
  const [timeWindows, setTimeWindows]           = useState('evenings')
  const [weeklyHoursGoal, setWeeklyHoursGoal]   = useState(15)
  const [breakStyle, setBreakStyle]             = useState('short_often')
  const [country, setCountry]                   = useState('United States')
  const [currency, setCurrency]                 = useState('USD')
  const [monthlyBudgetMajor, setMonthlyBudgetMajor] = useState(50)
  const [activity, setActivity] = useState({ tasks: [], sessions: [], searches: [] })
  const [personalDetails, setPersonalDetails] = useState(null)
  const [displayName, setDisplayName] = useState(user?.username || user?.displayName || '')
  const [purpose, setPurpose] = useState('studies')
  const [scheduleMode, setScheduleMode] = useState('upload')
  const [scheduleFile, setScheduleFile] = useState(null)
  const [scheduleText, setScheduleText] = useState('')
  const scheduleInputRef = useRef(null)
  const [slidesFile, setSlidesFile] = useState(null)
  const slidesInputRef = useRef(null)

  const userId = user?.uid || user?.id
  const userName = user?.username || user?.displayName || user?.email?.split('@')[0] || 'Student'
  const accountType = user?.localOnly ? 'Guest' : 'Signed in'

  useEffect(() => {
    if (!userId) return
    studyApi.getStudyPlan(userId).then(plan => {
      if (plan) {
        setCourse(plan.course || '')
        setLevel(plan.level || 'university_yr1')
        setExamDate(plan.examDate || '')
        if (plan.availability?.days) setSelectedDays(plan.availability.days)
        if (plan.availability?.timeWindows) setTimeWindows(plan.availability.timeWindows)
        if (plan.availability?.weeklyHoursGoal) setWeeklyHoursGoal(plan.availability.weeklyHoursGoal)
        if (plan.breakStyle) setBreakStyle(plan.breakStyle)
        if (plan.country) setCountry(plan.country)
        if (plan.currency) setCurrency(plan.currency)
        if (plan.monthlyBudgetMinor !== undefined)
          setMonthlyBudgetMajor(plan.monthlyBudgetMinor / 100)
      }
      setLoading(false)
    })
  }, [userId, userName])

  useEffect(() => {
    if (!userId) return undefined
    let active = true
    studyApi.getPersonalDetails(userId).then(details => {
      if (!active || !details) return
      setPersonalDetails(details)
      setDisplayName(details.name || userName)
      setPurpose(details.purpose || 'studies')
      setScheduleMode(details.schedule?.mode === 'manual' ? 'manual' : 'upload')
      if (details.schedule?.mode === 'manual') setScheduleText(details.schedule.text || '')
      if (details.schedule?.mode === 'upload' && details.schedule.fileName) setScheduleFile(details.schedule)
      if (details.slides?.fileName) setSlidesFile(details.slides)
    })
    return () => { active = false }
  }, [userId, userName])

  useEffect(() => {
    if (!userId) return undefined
    let active = true
    Promise.allSettled([studyApi.getTasks(userId), studyApi.getSessions(userId), studyApi.getResearchHistory()]).then(([tasks, sessions, searches]) => {
      if (!active) return
      setActivity({
        tasks: tasks.status === 'fulfilled' ? tasks.value || [] : [],
        sessions: sessions.status === 'fulfilled' ? sessions.value || [] : [],
        searches: searches.status === 'fulfilled' ? searches.value || [] : [],
      })
    })
    return () => { active = false }
  }, [userId])

  const toggleDay = d =>
    setSelectedDays(prev => prev.includes(d) ? prev.filter(x => x !== d) : [...prev, d])

  async function handleSave(e) {
    e.preventDefault()
    if (!userId) return
    setSaveError('')
    if (displayName.trim().length < 2) return setSaveError('Please enter a name with at least two characters.')
    if (purpose === 'studies' && scheduleMode === 'upload' && !scheduleFile) return setSaveError('Upload your timetable PDF, or choose “Key it in” to type it.')
    if (purpose === 'studies' && scheduleMode === 'manual' && scheduleText.trim().length < 3) return setSaveError('Please describe your schedule.')
    setSaving(true)
    setSavedMsg('')
    try {
      await studyApi.saveStudyPlan(userId, {
        course: course.trim(),
        level,
        examDate: examDate || null,
        availability: { days: selectedDays, timeWindows, weeklyHoursGoal: Number(weeklyHoursGoal) || 10 },
        breakStyle,
        country,
        currency,
        monthlyBudgetMinor: Math.round((Number(monthlyBudgetMajor) || 0) * 100),
      })
      const details = {
        ...(personalDetails || {}),
        name: displayName.trim(),
        purpose,
        program: purpose === 'studies' ? course.trim() : null,
        schedule: purpose !== 'studies' ? null : scheduleMode === 'upload'
          ? scheduleFile
          : { mode: 'manual', text: scheduleText.trim() },
        slides: slidesFile,
      }
      await studyApi.savePersonalDetails(userId, details)
      setPersonalDetails(details)
      setSavedMsg('Saved')
      setTimeout(() => setSavedMsg(''), 3000)
    } finally {
      setSaving(false)
    }
  }

  async function handleAvatarPick(e) {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    setAvatarError('')
    if (!file.type.startsWith('image/')) {
      setAvatarError('Please choose an image file.')
      return
    }
    try {
      updateAvatar(await fileToAvatar(file))
    } catch (err) {
      console.error('Could not load avatar image:', err)
      setAvatarError('That image could not be used. Try a different file.')
    }
  }

  if (loading) return <div className="view-loading"><span className="spinner" /></div>

  return (
    <section className="settings-section-panel profile-settings-page">
      <header className="section-panel-header">
        <h2>Profile</h2>
        <p className="section-panel-sub">Your account, studies, schedule and currency.</p>
      </header>

      <div className="settings-block account-block">
        <h3>Account</h3>

        {/* ── Circular profile photo upload ── */}
        <div className="profile-photo-wrap">
          <div className="profile-photo-ring">
            {/* Avatar image or initials fallback */}
            <div className="profile-photo-circle" onClick={() => fileInputRef.current?.click()} title="Change profile photo">
              <Avatar user={user} size={120} className="profile-avatar-large" />
              {/* Camera overlay — always visible on hover */}
              <div className="profile-photo-overlay" aria-hidden="true">
                <Camera size={22} />
                <span>{user?.avatar ? 'Change' : 'Upload'}</span>
              </div>
            </div>

            {/* Hidden file input */}
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              hidden
              onChange={handleAvatarPick}
            />
          </div>

          {/* Identity below the circle */}
          <div className="profile-photo-identity">
            <span className="profile-username">{userName}</span>
            <span className="profile-email">{user?.localOnly ? 'Guest account on this device' : user?.email || 'Local account'}</span>
            <span className="profile-badge">{accountType}</span>
          </div>

          {/* Action buttons below identity */}
          <div className="profile-photo-actions">
            <button
              type="button"
              className="profile-photo-btn primary"
              onClick={() => fileInputRef.current?.click()}
            >
              <Camera size={14} />
              {user?.avatar ? 'Change photo' : 'Add photo'}
            </button>
            {user?.avatar && (
              <button
                type="button"
                className="profile-photo-btn ghost"
                onClick={() => updateAvatar(null)}
              >
                <Trash2 size={14} />
                Remove
              </button>
            )}
          </div>

          {avatarError && <p className="auth-error profile-avatar-err" role="alert">{avatarError}</p>}
        </div>
      </div>

      <ProfileActivity {...activity} />

      <form onSubmit={handleSave} className="settings-form">
        {/* Academic */}
        <div className="settings-block profile-about-block">
          <h3>About you</h3>
          <div className="form-group">
            <label htmlFor="sp-name" className="form-label">Name</label>
            <input id="sp-name" className="form-input" value={displayName} onChange={event => setDisplayName(event.target.value)} placeholder="What should Grove call you?" />
          </div>
          <div className="form-group">
            <label htmlFor="sp-purpose" className="form-label">Purpose</label>
            <select id="sp-purpose" className="form-select" value={purpose} onChange={event => setPurpose(event.target.value)}>
              <option value="studies">Studies</option>
              <option value="project_management">Project management</option>
            </select>
          </div>
          <div className="form-group">
            <label htmlFor="sp-course" className="form-label">Program or subject</label>
            <input
              id="sp-course" className="form-input"
              value={course} onChange={e => setCourse(e.target.value)}
              placeholder="e.g. Molecular Biology"
            />
          </div>
          <div className="form-row">
            <div className="form-group">
              <label htmlFor="sp-level" className="form-label">Level</label>
              <select id="sp-level" className="form-select" value={level} onChange={e => setLevel(e.target.value)}>
                <option value="high_school">High School</option>
                <option value="university_yr1">University — 1st Year</option>
                <option value="university_yr2">University — 2nd Year</option>
                <option value="university_yr3">University — 3rd Year</option>
                <option value="university_yr4">University — 4th Year</option>
                <option value="postgraduate">Postgraduate</option>
                <option value="professional">Professional Exam</option>
                <option value="self_study">Self-Study</option>
              </select>
            </div>
            <div className="form-group">
              <label htmlFor="sp-exam" className="form-label">Target Exam Date</label>
              <input id="sp-exam" type="date" className="form-input" value={examDate} onChange={e => setExamDate(e.target.value)} />
            </div>
          </div>
        </div>

        <div className="settings-block profile-schedule-block">
          <h3>Schedule and conditions</h3>
          <div className="profile-schedule-options" role="radiogroup" aria-label="How to add your schedule">
            <button type="button" role="radio" aria-checked={scheduleMode === 'upload'} className={scheduleMode === 'upload' ? 'active' : ''} onClick={() => setScheduleMode('upload')}>Upload a PDF</button>
            <button type="button" role="radio" aria-checked={scheduleMode === 'manual'} className={scheduleMode === 'manual' ? 'active' : ''} onClick={() => setScheduleMode('manual')}>Key it in</button>
          </div>
          {scheduleMode === 'upload' ? (
            <div className="profile-schedule-upload">
              <input ref={scheduleInputRef} type="file" accept="application/pdf,.pdf" hidden onChange={event => {
                const file = event.target.files?.[0]
                event.target.value = ''
                if (file && file.type && file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) {
                  setSaveError('Your schedule needs to be a PDF file.')
                  return
                }
                if (file) {
                  setSaveError('')
                  setScheduleFile({ mode: 'upload', fileName: file.name, fileSize: file.size, fileType: file.type || 'application/pdf' })
                }
              }} />
              <button type="button" onClick={() => scheduleInputRef.current?.click()}><Upload size={17} />{scheduleFile?.fileName || 'Choose a timetable PDF'}</button>
              <span>Upload your timetable or lecture schedule as a PDF.</span>
            </div>
          ) : (
            <div className="form-group">
              <label htmlFor="sp-schedule" className="form-label">Describe your schedule</label>
              <textarea id="sp-schedule" className="form-input profile-schedule-text" value={scheduleText} onChange={event => setScheduleText(event.target.value)} placeholder="e.g. Lectures Mon–Wed mornings, labs Thursday, exams in June…" rows={3} />
            </div>
          )}
          <div className="profile-slides-upload">
            <label htmlFor="sp-slides" className="form-label">Slides <span>(optional)</span></label>
            <input id="sp-slides" ref={slidesInputRef} type="file" accept=".pdf,.ppt,.pptx,application/pdf,application/vnd.ms-powerpoint,application/vnd.openxmlformats-officedocument.presentationml.presentation" hidden onChange={event => {
              const file = event.target.files?.[0]
              event.target.value = ''
              if (file && !/\.(pdf|ppt|pptx)$/i.test(file.name)) {
                setSaveError('Slides must be a PDF or PowerPoint file.')
                return
              }
              if (file) {
                setSaveError('')
                setSlidesFile({ fileName: file.name, fileSize: file.size, fileType: file.type })
              }
            }} />
            <button type="button" onClick={() => slidesInputRef.current?.click()}><Upload size={17} />{slidesFile?.fileName || 'Add slides, PDF or PowerPoint'}</button>
          </div>
        </div>

        {/* Schedule */}
        <div className="settings-block profile-rhythm-block">
          <h3>Study rhythm</h3>
          <div className="form-group">
            <span className="form-label">Study Days</span>
            <div className="days-picker">
              {DAYS.map(d => {
                const active = selectedDays.includes(d)
                return (
                  <button key={d} type="button"
                    className={`day-chip ${active ? 'active' : ''}`}
                    onClick={() => toggleDay(d)}
                  >{d}</button>
                )
              })}
            </div>
          </div>
          <div className="form-row">
            <div className="form-group">
              <label htmlFor="sp-window" className="form-label">Time Window</label>
              <select id="sp-window" className="form-select" value={timeWindows} onChange={e => setTimeWindows(e.target.value)}>
                <option value="mornings">Mornings (6 AM – 11 AM)</option>
                <option value="afternoons">Afternoons (12 PM – 5 PM)</option>
                <option value="evenings">Evenings (6 PM – 11 PM)</option>
                <option value="flexible">Flexible</option>
              </select>
            </div>
            <div className="form-group">
              <label htmlFor="sp-break" className="form-label">Break Style</label>
              <select id="sp-break" className="form-select" value={breakStyle} onChange={e => setBreakStyle(e.target.value)}>
                <option value="short_often">Short and often (25/5)</option>
                <option value="long_rare">Long and rare (60/15)</option>
                <option value="mix">Gentle mix</option>
              </select>
            </div>
          </div>
          <div className="form-group">
            <label htmlFor="sp-hours" className="form-label">
              Weekly Study Goal: <strong>{weeklyHoursGoal} hours</strong>
            </label>
            <input id="sp-hours" type="range" min="2" max="50" step="1"
              className="form-range" value={weeklyHoursGoal}
              onChange={e => setWeeklyHoursGoal(Number(e.target.value))} />
          </div>
        </div>

        {/* Currency */}
        <div className="settings-block">
          <h3>Currency & Budget</h3>
          <div className="form-row">
            <div className="form-group">
              <label htmlFor="sp-currency" className="form-label">Currency</label>
              <select id="sp-currency" className="form-select" value={currency} onChange={e => setCurrency(e.target.value)}>
                {CURRENCIES.map(c => (
                  <option key={c.code} value={c.code}>{c.code} — {c.name}</option>
                ))}
              </select>
            </div>
            <div className="form-group">
              <label htmlFor="sp-budget" className="form-label">Monthly Study Budget ({currency})</label>
              <input id="sp-budget" type="number" min="0" className="form-input"
                value={monthlyBudgetMajor}
                onChange={e => setMonthlyBudgetMajor(Math.max(0, Number(e.target.value)))} />
            </div>
          </div>
        </div>

        <div className="settings-save-row">
          <button type="submit" className="btn-primary" disabled={saving}>
            <Save size={15} /> {saving ? 'Saving…' : 'Save changes'}
          </button>
          {savedMsg && (
            <span className="save-inline-msg">
              <Check size={13} /> {savedMsg}
            </span>
          )}
        </div>
        {saveError && <p className="profile-save-error" role="alert">{saveError}</p>}
      </form>

      <div className="settings-block signout-block">
        <div className="signout-copy">
          <span className="signout-title">Sign out</span>
          <p className="signout-sub">You will return to the sign-in screen. Your planner entries stay saved on this device.</p>
        </div>
        <button type="button" className="btn-danger-outline" onClick={() => logout()}>
          <LogOut size={15} /> Sign out
        </button>
      </div>
    </section>
  )
}

async function fileToAvatar(file) {
  const bitmap = await createImageBitmap(file)
  const size = 256
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d')
  const scale = Math.max(size / bitmap.width, size / bitmap.height)
  const width = bitmap.width * scale
  const height = bitmap.height * scale
  ctx.drawImage(bitmap, (size - width) / 2, (size - height) / 2, width, height)
  if (typeof bitmap.close === 'function') bitmap.close()
  return canvas.toDataURL('image/jpeg', 0.86)
}
