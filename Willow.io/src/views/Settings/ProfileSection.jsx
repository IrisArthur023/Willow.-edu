import React, { useState, useEffect } from 'react'
import { useAuth } from '../../AuthContext'
import { studyApi } from '../../services/studyApi'
import { Save, Check } from 'lucide-react'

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
  const { user } = useAuth()
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [savedMsg, setSavedMsg] = useState('')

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

  if (loading) return <div className="view-loading"><span className="spinner" /></div>

  return (
    <section className="settings-section-panel">
      <header className="section-panel-header">
        <h2>Profile</h2>
        <p className="section-panel-sub">Your academic profile, schedule preferences, and currency.</p>
      </header>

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
    </section>
  )
}
