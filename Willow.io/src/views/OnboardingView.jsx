import { useState, useEffect } from 'react'
import { useLocation } from 'wouter'
import { useAuth } from '../AuthContext'
import { studyApi } from '../services/studyApi'
import { 
  BookOpen, 
  Calendar, 
  Coffee, 
  DollarSign, 
  CalendarCheck2, 
  ShieldCheck, 
  ArrowRight, 
  ArrowLeft,
  Check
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

export default function OnboardingView() {
  const { user } = useAuth()
  const [, setLocation] = useLocation()
  const [step, setStep] = useState(1)
  const [saving, setSaving] = useState(false)
  const [gcalStatus, setGcalStatus] = useState('idle') // idle | connecting | connected

  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    const calendarStatus = params.get('calendar')
    if (calendarStatus === 'connected' || calendarStatus === 'error') {
      setStep(5)
      setGcalStatus(calendarStatus)
      window.history.replaceState({}, '', window.location.pathname)
    }
  }, [])

  // Form State
  const [course, setCourse] = useState('')
  const [level, setLevel] = useState('university_yr1')
  const [examDate, setExamDate] = useState('')

  const [selectedDays, setSelectedDays] = useState(['Mon', 'Tue', 'Wed', 'Thu', 'Fri'])
  const [timeWindows, setTimeWindows] = useState('evenings') // mornings | afternoons | evenings | flexible
  const [weeklyHoursGoal, setWeeklyHoursGoal] = useState(15)

  const [breakStyle, setBreakStyle] = useState('short_often') // short_often | long_rare | mix

  const [country, setCountry] = useState('United States')
  const [currency, setCurrency] = useState('USD')
  const [monthlyBudgetMajor, setMonthlyBudgetMajor] = useState(50) // in major unit (e.g. $50)

  const userId = user?.uid || user?.id

  // Load existing if revisiting
  useEffect(() => {
    if (!userId) return
    studyApi.getStudyPlan(userId).then(plan => {
      if (plan) {
        if (plan.course) setCourse(plan.course)
        if (plan.level) setLevel(plan.level)
        if (plan.examDate) setExamDate(plan.examDate)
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
    })
  }, [userId])

  const toggleDay = (d) => {
    setSelectedDays(prev => 
      prev.includes(d) ? prev.filter(x => x !== d) : [...prev, d]
    )
  }

  async function handleComplete(connectGcal = false) {
    if (!userId) return
    setSaving(true)
    try {
      const answers = {
        course: course.trim() || 'General Studies',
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
        monthlyBudgetMinor: Math.round((Number(monthlyBudgetMajor) || 0) * 100),
        onboardingCompleted: true
      }

      await studyApi.saveStudyPlan(userId, answers)

      if (connectGcal) {
        setGcalStatus('connecting')
        await studyApi.connectCalendar(userId)
        setGcalStatus('connected')
      }

      // Mark completed and open the student calendar.
      setLocation('/calendar')
    } catch (err) {
      if (connectGcal) setGcalStatus('error')
      console.error('Failed saving onboarding answers:', err)
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="onboarding-page">
      <div className="onboarding-card">
        {/* Progress indicator */}
        <div className="onboarding-progress" role="progressbar" aria-valuenow={step} aria-valuemin={1} aria-valuemax={5}>
          <div className="progress-bar-fill" style={{ width: `${(step / 5) * 100}%` }} />
        </div>

        <div className="onboarding-header">
          <span className="step-counter">Step {step} of 5</span>
          <h1 className="onboarding-title">
            {step === 1 && 'What are you studying?'}
            {step === 2 && 'When can you study?'}
            {step === 3 && 'How do you like to take breaks?'}
            {step === 4 && 'Country, currency & study budget'}
            {step === 5 && 'Optional Google Calendar sync'}
          </h1>
          <p className="onboarding-sub">
            {step === 1 && 'Tell Grove about your subjects and target milestones.'}
            {step === 2 && 'Set your weekly hours goal and when you are most available.'}
            {step === 3 && 'Grove can tune focus sessions to your rhythm without pressure.'}
            {step === 4 && 'Track essential study expenses quietly within your comfort zone.'}
            {step === 5 && 'Grove can read event details and availability to fit study time around your plans. Access is read-only.'}
          </p>
        </div>

        <div className="onboarding-body">
          {/* STEP 1: What are you studying? */}
          {step === 1 && (
            <div className="form-step">
              <label htmlFor="course-input" className="form-label">Course or Subject</label>
              <input
                id="course-input"
                className="form-input"
                value={course}
                onChange={e => setCourse(e.target.value)}
                placeholder="e.g. Molecular Biology, Calculus II, English Literature"
                autoFocus
              />

              <label htmlFor="level-select" className="form-label mt-4">Current Level</label>
              <select
                id="level-select"
                className="form-select"
                value={level}
                onChange={e => setLevel(e.target.value)}
              >
                <option value="high_school">High School</option>
                <option value="university_yr1">University — 1st Year (Freshman)</option>
                <option value="university_yr2">University — 2nd Year (Sophomore)</option>
                <option value="university_yr3">University — 3rd Year (Junior)</option>
                <option value="university_yr4">University — 4th Year (Senior)</option>
                <option value="postgraduate">Master's / Postgraduate</option>
                <option value="professional">Professional Exam / Certification</option>
                <option value="self_study">Independent Self-Study</option>
              </select>

              <label htmlFor="exam-date" className="form-label mt-4">Optional Exam or Milestone Date</label>
              <input
                id="exam-date"
                type="date"
                className="form-input"
                value={examDate}
                onChange={e => setExamDate(e.target.value)}
              />
            </div>
          )}

          {/* STEP 2: When can you study? */}
          {step === 2 && (
            <div className="form-step">
              <span className="form-label">Study Days</span>
              <div className="days-picker" role="group" aria-label="Study days of the week">
                {DAYS.map(d => {
                  const active = selectedDays.includes(d)
                  return (
                    <button
                      key={d}
                      type="button"
                      className={`day-chip ${active ? 'active' : ''}`}
                      onClick={() => toggleDay(d)}
                      aria-pressed={active}
                    >
                      {d}
                    </button>
                  )
                })}
              </div>

              <label htmlFor="time-windows" className="form-label mt-4">Preferred Time Window</label>
              <select
                id="time-windows"
                className="form-select"
                value={timeWindows}
                onChange={e => setTimeWindows(e.target.value)}
              >
                <option value="mornings">Early Mornings (6 AM – 11 AM)</option>
                <option value="afternoons">Afternoons (12 PM – 5 PM)</option>
                <option value="evenings">Evenings (6 PM – 11 PM)</option>
                <option value="flexible">Flexible / Any time</option>
              </select>

              <label htmlFor="hours-goal" className="form-label mt-4">
                Weekly Study Goal: <strong>{weeklyHoursGoal} hours</strong>
              </label>
              <input
                id="hours-goal"
                type="range"
                min="2"
                max="50"
                step="1"
                className="form-range"
                value={weeklyHoursGoal}
                onChange={e => setWeeklyHoursGoal(Number(e.target.value))}
              />
              <div className="range-labels">
                <span>2 hrs</span>
                <span>25 hrs</span>
                <span>50 hrs</span>
              </div>
            </div>
          )}

          {/* STEP 3: Break Style */}
          {step === 3 && (
            <div className="form-step">
              <div className="option-cards" role="radiogroup" aria-label="Break style preference">
                <div
                  className={`option-card ${breakStyle === 'short_often' ? 'active' : ''}`}
                  onClick={() => setBreakStyle('short_often')}
                  role="radio"
                  aria-checked={breakStyle === 'short_often'}
                  tabIndex={0}
                >
                  <div className="option-icon"><Coffee size={18} /></div>
                  <div className="option-info">
                    <strong className="option-title">Short and Often</strong>
                    <p className="option-desc">25 to 30 min focus blocks with 5 min quiet resets. Best for rapid recall and preventing fatigue.</p>
                  </div>
                </div>

                <div
                  className={`option-card ${breakStyle === 'long_rare' ? 'active' : ''}`}
                  onClick={() => setBreakStyle('long_rare')}
                  role="radio"
                  aria-checked={breakStyle === 'long_rare'}
                  tabIndex={0}
                >
                  <div className="option-icon"><BookOpen size={18} /></div>
                  <div className="option-info">
                    <strong className="option-title">Long and Rare</strong>
                    <p className="option-desc">60 to 90 min deep immersion blocks with 15-20 min breaks. Ideal for complex problem solving.</p>
                  </div>
                </div>

                <div
                  className={`option-card ${breakStyle === 'mix' ? 'active' : ''}`}
                  onClick={() => setBreakStyle('mix')}
                  role="radio"
                  aria-checked={breakStyle === 'mix'}
                  tabIndex={0}
                >
                  <div className="option-icon"><CalendarCheck2 size={18} /></div>
                  <div className="option-info">
                    <strong className="option-title">A Gentle Mix</strong>
                    <p className="option-desc">Grove adjusts session pacing based on time of day and how fresh you feel.</p>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* STEP 4: Country, Currency & Budget */}
          {step === 4 && (
            <div className="form-step">
              <label htmlFor="country-input" className="form-label">Country</label>
              <input
                id="country-input"
                className="form-input"
                value={country}
                onChange={e => setCountry(e.target.value)}
                placeholder="e.g. United Kingdom, Nigeria, Canada, India"
              />

              <label htmlFor="currency-select" className="form-label mt-4">Currency</label>
              <select
                id="currency-select"
                className="form-select"
                value={currency}
                onChange={e => setCurrency(e.target.value)}
              >
                {CURRENCIES.map(c => (
                  <option key={c.code} value={c.code}>
                    {c.code} — {c.name} ({c.symbol})
                  </option>
                ))}
              </select>

              <label htmlFor="budget-input" className="form-label mt-4">
                Monthly Study Budget ({currency})
              </label>
              <div className="input-with-symbol">
                <span className="currency-symbol">
                  {CURRENCIES.find(c => c.code === currency)?.symbol || '$'}
                </span>
                <input
                  id="budget-input"
                  type="number"
                  min="0"
                  step="1"
                  className="form-input with-prefix"
                  value={monthlyBudgetMajor}
                  onChange={e => setMonthlyBudgetMajor(Math.max(0, Number(e.target.value)))}
                  placeholder="50"
                />
              </div>
              <p className="field-hint">
                Covers textbooks, stationery, courses, internet data, and transport. Stored in minor units. No bank connection ever.
              </p>
            </div>
          )}

          {/* STEP 5: Optional Google Calendar */}
          {step === 5 && (
            <div className="form-step gcal-step">
              <div className="gcal-explainer">
                <div className="gcal-badge">
                  <CalendarCheck2 size={24} className="accent-icon" />
                </div>
                <h2>Connect Google Calendar (Optional)</h2>
                <p>
                  Grove asks Google for your basic profile (name, email, and profile), read-only access to calendar events, and free/busy availability. This helps Grove show your plans and find open study times. Grove cannot create, edit, or delete calendar events. The backend handles Google authorization and keeps tokens off this device.
                </p>
                <ul className="gcal-features-list">
                  <li>
                    <Check size={14} className="check-icon" /> Grove reads event times and details to coordinate study blocks.
                  </li>
                  <li>
                    <Check size={14} className="check-icon" /> Read-only access means Grove cannot edit, delete, or create events.
                  </li>
                  <li>
                    <Check size={14} className="check-icon" /> Grove uses your free/busy times to suggest open study blocks.
                  </li>
                  <li>
                    <Check size={14} className="check-icon" /> Calendar tokens stay securely on the server only, never in your browser.
                  </li>
                  <li>
                    <Check size={14} className="check-icon" /> Disconnect anytime with one click in Settings.
                  </li>
                </ul>

                {gcalStatus === 'connected' ? (
                  <div className="gcal-connected-pill">
                    <Check size={15} /> Google Calendar Connected
                  </div>
                ) : (
                  <>
                    {gcalStatus === 'error' && (
                      <p role="alert">Google Calendar connection failed. Check the OAuth client and try again.</p>
                    )}
                  <button
                    type="button"
                    className="btn-google-calendar"
                    onClick={() => handleComplete(true)}
                    disabled={saving}
                  >
                    <Calendar size={16} />
                    {saving ? 'Connecting Google Calendar…' : 'Connect with Google Calendar'}
                  </button>
                  </>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Short Privacy Note */}
        <div className="onboarding-privacy-note">
          <ShieldCheck size={14} />
          <span>All of this data is private to you. It will never appear in study pods or the community.</span>
        </div>

        {/* Navigation Buttons */}
        <div className="onboarding-footer">
          {step > 1 ? (
            <button
              type="button"
              className="btn-ghost"
              onClick={() => setStep(s => s - 1)}
              disabled={saving}
            >
              <ArrowLeft size={15} /> Back
            </button>
          ) : <div />}

          {step < 5 ? (
            <button
              type="button"
              className="btn-primary"
              onClick={() => setStep(s => s + 1)}
            >
              Continue <ArrowRight size={15} />
            </button>
          ) : (
            <div className="step-5-actions">
              <button
                type="button"
                className="btn-ghost"
                onClick={() => handleComplete(false)}
                disabled={saving}
              >
                Skip for now
              </button>
              <button
                type="button"
                className="btn-primary"
                onClick={() => handleComplete(false)}
                disabled={saving}
              >
                {saving ? 'Saving answers…' : 'Complete onboarding'}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
