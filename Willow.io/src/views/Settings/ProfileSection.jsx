import React, { useState, useEffect, useRef } from 'react'
import { useAuth } from '../../AuthContext'
import { studyApi } from '../../services/studyApi'
import Avatar from '../../components/Avatar'
import { Save, Check, Camera, Trash2, LogOut, Upload } from 'lucide-react'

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

export default function ProfileSection() {
  const { user, updateAvatar, logout } = useAuth()
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [savedMsg, setSavedMsg] = useState('')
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

  const userId = user?.uid || user?.id
  const userName = user?.username || user?.displayName || user?.email?.split('@')[0] || 'Student'
  const accountType = user?.localOnly ? 'Guest session' : 'Signed in'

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
  }, [userId])

  const toggleDay = d =>
    setSelectedDays(prev => prev.includes(d) ? prev.filter(x => x !== d) : [...prev, d])

  async function handleSave(e) {
    e.preventDefault()
    if (!userId) return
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
    <section className="settings-section-panel">
      <header className="section-panel-header">
        <h2>Profile</h2>
        <p className="section-panel-sub">Your account, academic profile, schedule preferences, and currency.</p>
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
            <span className="profile-email">{user?.email || 'Local account'}</span>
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

      <form onSubmit={handleSave} className="settings-form">
        {/* Academic */}
        <div className="settings-block">
          <h3>Academic</h3>
          <div className="form-group">
            <label htmlFor="sp-course" className="form-label">Course or Subject</label>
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

        {/* Schedule */}
        <div className="settings-block">
          <h3>Availability & Rhythm</h3>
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
