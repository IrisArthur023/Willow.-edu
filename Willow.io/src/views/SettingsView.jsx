import React, { useState, useEffect } from 'react'
import { useAuth } from '../AuthContext'
import { studyApi } from '../services/studyApi'
import { 
  Save, 
  Download, 
  Trash2, 
  Calendar, 
  ShieldCheck, 
  Check, 
  AlertTriangle 
} from 'lucide-react'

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

export default function SettingsView() {
  const { user } = useAuth()
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [savedSuccess, setSavedSuccess] = useState(false)

  // Fields
  const [course, setCourse] = useState('')
  const [level, setLevel] = useState('university_yr1')
  const [examDate, setExamDate] = useState('')
  const [selectedDays, setSelectedDays] = useState(['Mon', 'Tue', 'Wed', 'Thu', 'Fri'])
  const [timeWindows, setTimeWindows] = useState('evenings')
  const [weeklyHoursGoal, setWeeklyHoursGoal] = useState(15)
  const [breakStyle, setBreakStyle] = useState('short_often')
  const [country, setCountry] = useState('United States')
  const [currency, setCurrency] = useState('USD')
  const [monthlyBudgetMajor, setMonthlyBudgetMajor] = useState(50)

  // Calendar
  const [gcalConnected, setGcalConnected] = useState(false)
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false)
  const [deleteStatus, setDeleteStatus] = useState('')

  const userId = user?.uid || user?.id

  useEffect(() => {
    if (!userId) return
    Promise.all([
      studyApi.getStudyPlan(userId),
      studyApi.getCalendarConnection(userId)
    ]).then(([plan, cal]) => {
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
        if (plan.monthlyBudgetMinor !== undefined) {
          setMonthlyBudgetMajor(plan.monthlyBudgetMinor / 100)
        }
      }
      setGcalConnected(Boolean(cal?.connected))
      setLoading(false)
    })
  }, [userId])

  const toggleDay = (d) => {
    setSelectedDays(prev => 
      prev.includes(d) ? prev.filter(x => x !== d) : [...prev, d]
    )
  }

  async function handleSave(e) {
    e.preventDefault()
    if (!userId) return
    setSaving(true)
    setSavedSuccess(false)
    try {
      const data = {
        course: course.trim(),
        level,
        examDate: examDate || null,
        availability: {
          days: selectedDays,
          timeWindows,
          weeklyHoursGoal: Number(weeklyHoursGoal) || 10
        },
        breakStyle,
        country,
        currency,
        monthlyBudgetMinor: Math.round((Number(monthlyBudgetMajor) || 0) * 100)
      }
      await studyApi.saveStudyPlan(userId, data)
      setSavedSuccess(true)
      setTimeout(() => setSavedSuccess(false), 3000)
    } finally {
      setSaving(false)
    }
  }

  async function handleDisconnectCalendar() {
    if (!userId) return
    await studyApi.disconnectCalendar(userId)
    setGcalConnected(false)
  }

  async function handleConnectCalendar() {
    if (!userId) return
    await studyApi.connectCalendar(userId)
    setGcalConnected(true)
  }

  async function handleDeleteData() {
    if (!userId) return
    setDeleteStatus('deleting')
    await studyApi.deleteData(userId)
    setDeleteStatus('deleted')
    setTimeout(() => {
      window.location.reload()
    }, 1200)
  }

  if (loading) {
    return <div className="view-loading"><span className="spinner" /></div>
  }

  return (
    <div className="view settings-view">
      <div className="settings-container">
        <div className="settings-header">
          <h1>Study & Budget Settings</h1>
          <p className="settings-sub">
            Review and adapt your study curriculum, schedule, break preferences, and monthly allowances.
          </p>
        </div>

        <form onSubmit={handleSave} className="settings-form">
          {/* 1. Academic Details */}
          <section className="settings-section">
            <h2>Academic Details</h2>
            <div className="form-group">
              <label htmlFor="settings-course" className="form-label">Course or Subject</label>
              <input
                id="settings-course"
                className="form-input"
                value={course}
                onChange={e => setCourse(e.target.value)}
                placeholder="e.g. Molecular Biology"
              />
            </div>

            <div className="form-row">
              <div className="form-group">
                <label htmlFor="settings-level" className="form-label">Level</label>
                <select
                  id="settings-level"
                  className="form-select"
                  value={level}
                  onChange={e => setLevel(e.target.value)}
                >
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
                <label htmlFor="settings-exam" className="form-label">Target Exam Date</label>
                <input
                  id="settings-exam"
                  type="date"
                  className="form-input"
                  value={examDate}
                  onChange={e => setExamDate(e.target.value)}
                />
              </div>
            </div>
          </section>

          {/* 2. Availability & Goals */}
          <section className="settings-section">
            <h2>Availability & Rhythm</h2>
            <div className="form-group">
              <span className="form-label">Study Days</span>
              <div className="days-picker">
                {DAYS.map(d => {
                  const active = selectedDays.includes(d)
                  return (
                    <button
                      key={d}
                      type="button"
                      className={`day-chip ${active ? 'active' : ''}`}
                      onClick={() => toggleDay(d)}
                    >
                      {d}
                    </button>
                  )
                })}
              </div>
            </div>

            <div className="form-row">
              <div className="form-group">
                <label htmlFor="settings-window" className="form-label">Time Window</label>
                <select
                  id="settings-window"
                  className="form-select"
                  value={timeWindows}
                  onChange={e => setTimeWindows(e.target.value)}
                >
                  <option value="mornings">Mornings (6 AM – 11 AM)</option>
                  <option value="afternoons">Afternoons (12 PM – 5 PM)</option>
                  <option value="evenings">Evenings (6 PM – 11 PM)</option>
                  <option value="flexible">Flexible</option>
                </select>
              </div>

              <div className="form-group">
                <label htmlFor="settings-break" className="form-label">Break Style</label>
                <select
                  id="settings-break"
                  className="form-select"
                  value={breakStyle}
                  onChange={e => setBreakStyle(e.target.value)}
                >
                  <option value="short_often">Short and often (25/5)</option>
                  <option value="long_rare">Long and rare (60/15)</option>
                  <option value="mix">Gentle mix</option>
                </select>
              </div>
            </div>

            <div className="form-group">
              <label htmlFor="settings-hours" className="form-label">
                Weekly Study Goal: <strong>{weeklyHoursGoal} hours</strong>
              </label>
              <input
                id="settings-hours"
                type="range"
                min="2"
                max="50"
                step="1"
                className="form-range"
                value={weeklyHoursGoal}
                onChange={e => setWeeklyHoursGoal(Number(e.target.value))}
              />
            </div>
          </section>

          {/* 3. Currency & Budget */}
          <section className="settings-section">
            <h2>Currency & Budget</h2>
            <div className="form-row">
              <div className="form-group">
                <label htmlFor="settings-currency" className="form-label">Currency</label>
                <select
                  id="settings-currency"
                  className="form-select"
                  value={currency}
                  onChange={e => setCurrency(e.target.value)}
                >
                  {CURRENCIES.map(c => (
                    <option key={c.code} value={c.code}>{c.code} — {c.name}</option>
                  ))}
                </select>
              </div>

              <div className="form-group">
                <label htmlFor="settings-budget" className="form-label">Monthly Study Budget ({currency})</label>
                <input
                  id="settings-budget"
                  type="number"
                  min="0"
                  className="form-input"
                  value={monthlyBudgetMajor}
                  onChange={e => setMonthlyBudgetMajor(Math.max(0, Number(e.target.value)))}
                />
              </div>
            </div>
          </section>

          {/* Save Action */}
          <div className="settings-actions">
            <button type="submit" className="btn-primary" disabled={saving}>
              <Save size={16} />
              {saving ? 'Saving…' : 'Save Changes'}
            </button>
            {savedSuccess && (
              <span className="save-status-msg">
                <Check size={14} /> Saved successfully
              </span>
            )}
          </div>
        </form>

        {/* 4. Google Calendar (freebusy) */}
        <section className="settings-section calendar-section">
          <h2>Google Calendar (freebusy only)</h2>
          <p className="section-note">
            Willow requests only Google's <code>calendar.freebusy</code> scope to detect free study windows without reading event titles or details.
          </p>

          <div className="calendar-status-box">
            <div className="cal-status-info">
              <Calendar size={18} />
              <div>
                <strong>Status: {gcalConnected ? 'Connected (freebusy only)' : 'Disconnected'}</strong>
                <p>Tokens remain strictly on the server.</p>
              </div>
            </div>

            {gcalConnected ? (
              <button
                type="button"
                className="btn-danger-outline"
                onClick={handleDisconnectCalendar}
              >
                Disconnect Calendar
              </button>
            ) : (
              <button
                type="button"
                className="btn-secondary"
                onClick={handleConnectCalendar}
              >
                Connect Free/Busy
              </button>
            )}
          </div>
        </section>

        {/* 5. Privacy, Export & Delete Data */}
        <section className="settings-section privacy-section">
          <h2>Privacy & Data Controls</h2>
          <div className="privacy-badge-row">
            <ShieldCheck size={16} className="accent-icon" />
            <span>All your study and spending logs are strictly private to you. They are never visible in pods or leaderboards.</span>
          </div>

          <div className="data-rights-actions">
            <button
              type="button"
              className="btn-secondary"
              onClick={() => studyApi.exportData(userId)}
            >
              <Download size={15} /> Export My Data (JSON)
            </button>

            <button
              type="button"
              className="btn-danger-outline"
              onClick={() => setShowDeleteConfirm(true)}
            >
              <Trash2 size={15} /> Delete My Data
            </button>
          </div>

          {showDeleteConfirm && (
            <div className="delete-confirm-box" role="alert">
              <AlertTriangle size={18} className="danger-icon" />
              <div>
                <strong>Are you sure?</strong>
                <p>This will permanently delete your study sessions, expense records, budget, and onboarding answers from the server.</p>
                <div className="confirm-btns">
                  <button
                    type="button"
                    className="btn-ghost"
                    onClick={() => setShowDeleteConfirm(false)}
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    className="btn-danger"
                    onClick={handleDeleteData}
                    disabled={deleteStatus === 'deleting'}
                  >
                    {deleteStatus === 'deleting' ? 'Deleting…' : 'Yes, Delete Everything'}
                  </button>
                </div>
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  )
}
