import { useRef, useState } from 'react'
import { useLocation } from 'wouter'
import { Upload, FileText } from 'lucide-react'
import { useAuth } from '../AuthContext'
import { studyApi } from '../services/studyApi'
import { GroveIcon } from '../components/GroveLogo'

const PURPOSES = [
  { value: 'studies', label: 'Studies' },
  { value: 'project_management', label: 'Project management' },
]

export default function PersonalDetailsView() {
  const { user } = useAuth()
  const [, setLocation] = useLocation()
  const userId = user?.uid || user?.id

  const [name, setName] = useState(user?.username || user?.displayName || '')
  const [purpose, setPurpose] = useState('studies')
  const [program, setProgram] = useState('')
  const [scheduleMode, setScheduleMode] = useState('upload') // upload | manual
  const [scheduleFile, setScheduleFile] = useState(null)
  const [scheduleText, setScheduleText] = useState('')
  const [slidesFile, setSlidesFile] = useState(null)
  const [temporaryUse, setTemporaryUse] = useState(null) // true | false | null
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  const scheduleInputRef = useRef(null)
  const slidesInputRef = useRef(null)

  const isStudies = purpose === 'studies'

  function pickSchedule(event) {
    const file = event.target.files?.[0] || null
    event.target.value = ''
    if (file && file.type && file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) {
      setError('Schedule must be a PDF file.')
      return
    }
    setError('')
    setScheduleFile(file)
  }

  function pickSlides(event) {
    const file = event.target.files?.[0] || null
    event.target.value = ''
    if (file && !/\.(pdf|ppt|pptx)$/i.test(file.name)) {
      setError('Slides must be a PDF or PowerPoint file.')
      return
    }
    setError('')
    setSlidesFile(file)
  }

  async function handleSubmit(event) {
    event.preventDefault()
    setError('')
    if (name.trim().length < 2) return setError('Please enter your name (at least two characters).')
    if (!purpose) return setError('Please choose a purpose.')
    if (isStudies && program.trim().length < 2) return setError('Please enter your programme.')
    if (isStudies && scheduleMode === 'upload' && !scheduleFile) return setError('Upload your timetable PDF, or choose "Key it in" to type it.')
    if (isStudies && scheduleMode === 'manual' && scheduleText.trim().length < 3) return setError('Please describe your schedule.')

    if (!userId) return setError('Your session has expired. Please sign in again.')

    const details = {
      name: name.trim(),
      purpose,
      program: isStudies ? program.trim() : null,
      schedule: isStudies
        ? scheduleMode === 'upload'
          ? { mode: 'upload', fileName: scheduleFile.name, fileSize: scheduleFile.size, fileType: scheduleFile.type || 'application/pdf' }
          : { mode: 'manual', text: scheduleText.trim() }
        : null,
      slides: slidesFile ? { fileName: slidesFile.name, fileSize: slidesFile.size, fileType: slidesFile.type } : null,
      temporaryUse: temporaryUse === null ? null : temporaryUse,
    }

    setSaving(true)
    try {
      await studyApi.savePersonalDetails(userId, details)
      setLocation(isStudies ? '/onboarding' : '/')
    } catch (requestError) {
      setError(requestError?.message || 'We could not save your details. Please try again.')
      setSaving(false)
    }
  }

  return (
    <div className="grove-ui gu-screen">
      <div className="gu-col gu-col--wide gu-details-col">
        <header className="gu-auth-head">
          <span className="gu-brand" aria-hidden="true"><GroveIcon size={42} /></span>
          <h1 className="gu-title">Tell us about you</h1>
          <p className="gu-subtitle">This takes about a minute.</p>
        </header>

        <form onSubmit={handleSubmit} className="gu-form" noValidate>
          <div className="gu-field">
            <label className="gu-label" htmlFor="details-name">Name<span className="gu-required" aria-hidden="true">*</span></label>
            <input
              id="details-name"
              className="gu-input"
              type="text"
              value={name}
              onChange={event => setName(event.target.value)}
              placeholder="Ama Mensah"
              autoComplete="name"
              required
              aria-required="true"
            />
          </div>

          <div className="gu-field">
            <label className="gu-label" htmlFor="details-purpose">Purpose<span className="gu-required" aria-hidden="true">*</span></label>
            <select
              id="details-purpose"
              className="gu-select"
              value={purpose}
              onChange={event => setPurpose(event.target.value)}
              required
              aria-required="true"
            >
              {PURPOSES.map(option => (
                <option key={option.value} value={option.value}>{option.label}</option>
              ))}
            </select>
            {!isStudies && (
              <p className="gu-hint">Project management keeps things light — we won’t load the encyclopedia.</p>
            )}
          </div>

          {isStudies && (
            <div className="gu-field">
              <label className="gu-label" htmlFor="details-program">Program<span className="gu-required" aria-hidden="true">*</span></label>
              <input
                id="details-program"
                className="gu-input"
                type="text"
                value={program}
                onChange={event => setProgram(event.target.value)}
                placeholder="BSc Nursing"
                required
                aria-required="true"
              />
            </div>
          )}

          {isStudies && (
            <fieldset className="gu-fieldset">
              <legend className="gu-label">Schedule and conditions<span className="gu-required" aria-hidden="true">*</span></legend>
              <div className="gu-choice-row" role="radiogroup" aria-label="How to provide your schedule">
                <button
                  type="button"
                  role="radio"
                  aria-checked={scheduleMode === 'upload'}
                  className={`gu-choice${scheduleMode === 'upload' ? ' is-selected' : ''}`}
                  onClick={() => setScheduleMode('upload')}
                >
                  <span className="gu-dot" aria-hidden="true" /> Upload a PDF
                </button>
                <button
                  type="button"
                  role="radio"
                  aria-checked={scheduleMode === 'manual'}
                  className={`gu-choice${scheduleMode === 'manual' ? ' is-selected' : ''}`}
                  onClick={() => setScheduleMode('manual')}
                >
                  <span className="gu-dot" aria-hidden="true" /> Key it in
                </button>
              </div>

              {scheduleMode === 'upload' ? (
                <div className="gu-file">
                  <input
                    ref={scheduleInputRef}
                    type="file"
                    accept="application/pdf,.pdf"
                    className="gu-visually-hidden"
                    onChange={pickSchedule}
                    aria-label="Upload your timetable PDF"
                  />
                  {scheduleFile ? (
                    <div className="gu-file-name">
                      <span className="gu-file-label"><FileText size={16} aria-hidden="true" /> {scheduleFile.name}</span>
                      <button type="button" onClick={() => scheduleInputRef.current?.click()}>Replace</button>
                    </div>
                  ) : (
                    <button type="button" className="gu-file-drop" onClick={() => scheduleInputRef.current?.click()}>
                      <Upload size={18} aria-hidden="true" /> Upload your timetable PDF
                    </button>
                  )}
                </div>
              ) : (
                <textarea
                  id="details-schedule-text"
                  className="gu-textarea"
                  value={scheduleText}
                  onChange={event => setScheduleText(event.target.value)}
                  placeholder="e.g. Lectures Mon–Wed mornings, labs Thursday, exams in June…"
                  aria-labelledby="details-schedule-legend"
                />
              )}
            </fieldset>
          )}

          <div className="gu-field">
            <span className="gu-label">Slides <span className="gu-hint-inline">(optional)</span></span>
            <div className="gu-file">
              <input
                ref={slidesInputRef}
                type="file"
                accept=".pdf,.ppt,.pptx,application/pdf,application/vnd.ms-powerpoint,application/vnd.openxmlformats-officedocument.presentationml.presentation"
                className="gu-visually-hidden"
                onChange={pickSlides}
                aria-label="Upload slides (PDF or PowerPoint)"
              />
              {slidesFile ? (
                <div className="gu-file-name">
                  <span className="gu-file-label"><FileText size={16} aria-hidden="true" /> {slidesFile.name}</span>
                  <button type="button" onClick={() => slidesInputRef.current?.click()}>Replace</button>
                </div>
              ) : (
                <button type="button" className="gu-file-drop" onClick={() => slidesInputRef.current?.click()}>
                  <Upload size={18} aria-hidden="true" /> Add slides, PDF or PowerPoint
                </button>
              )}
            </div>
          </div>

          <fieldset className="gu-fieldset">
            <legend className="gu-label">Is the app for temporary use only? <span className="gu-hint-inline">(optional)</span></legend>
            <div className="gu-choice-row" role="radiogroup" aria-label="Temporary use">
              <button
                type="button"
                role="radio"
                aria-checked={temporaryUse === true}
                className={`gu-choice${temporaryUse === true ? ' is-selected' : ''}`}
                onClick={() => setTemporaryUse(true)}
              >
                <span className="gu-dot" aria-hidden="true" /> Yes
              </button>
              <button
                type="button"
                role="radio"
                aria-checked={temporaryUse === false}
                className={`gu-choice${temporaryUse === false ? ' is-selected' : ''}`}
                onClick={() => setTemporaryUse(false)}
              >
                <span className="gu-dot" aria-hidden="true" /> No
              </button>
            </div>
          </fieldset>

          {error && <p className="gu-error" role="alert" aria-live="assertive">{error}</p>}

          <button type="submit" className="gu-btn gu-btn-primary gu-btn-block" disabled={saving}>
            {saving ? 'Saving…' : 'Save and continue'}
          </button>
        </form>
      </div>
    </div>
  )
}
