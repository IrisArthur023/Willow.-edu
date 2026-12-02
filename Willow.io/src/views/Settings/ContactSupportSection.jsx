import { useState } from 'react'
import { LifeBuoy, Mail, Send } from 'lucide-react'

const SUPPORT_EMAIL = 'support@grove.study'

export default function ContactSupportSection() {
  const [subject, setSubject] = useState('')
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [sent, setSent] = useState(false)

  function askForHelp(event) {
    event.preventDefault()
    setError('')
    setSent(false)
    if (subject.trim().length < 3) return setError('Add a short subject so we know what this is about.')
    if (message.trim().length < 10) return setError('Tell us a little more so we can help (at least 10 characters).')
    const mailto = `mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent(subject.trim())}&body=${encodeURIComponent(message.trim())}`
    window.location.href = mailto
    setSent(true)
  }

  const emailHref = `mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent('Help with Grove')}`

  return (
    <section className="settings-section-panel">
      <div className="grove-ui gu-stack">
        <header className="gu-stack" style={{ gap: 4 }}>
          <p className="gu-eyebrow">CONTACT SUPPORT</p>
          <h2 className="gu-section-title">We’re here to help</h2>
          <p className="gu-subtitle">Ask a question or reach us directly.</p>
        </header>

        <form className="gu-form" onSubmit={askForHelp} noValidate>
          <h3 className="gu-hand" style={{ fontSize: '1.3rem', display: 'flex', alignItems: 'center', gap: 8 }}>
            <LifeBuoy size={18} aria-hidden="true" /> Ask for help
          </h3>
          <div className="gu-field">
            <label className="gu-label" htmlFor="support-subject">Subject</label>
            <input
              id="support-subject"
              className="gu-input"
              value={subject}
              onChange={event => { setSubject(event.target.value); setSent(false) }}
              placeholder="e.g. Trouble uploading my timetable"
              maxLength={120}
            />
          </div>
          <div className="gu-field">
            <label className="gu-label" htmlFor="support-message">Message</label>
            <textarea
              id="support-message"
              className="gu-textarea"
              rows={5}
              value={message}
              onChange={event => { setMessage(event.target.value); setSent(false) }}
              placeholder="Tell us what’s happening…"
              maxLength={2000}
            />
          </div>
          {error && <p className="gu-error" role="alert">{error}</p>}
          {sent && !error && <p className="gu-hint" role="status">Opening your email app with this message…</p>}
          <button type="submit" className="gu-btn gu-btn-primary">
            <Send size={16} aria-hidden="true" /> Send message
          </button>
        </form>

        <hr className="gu-divider" />

        <div className="gu-stack" style={{ gap: 10 }}>
          <h3 className="gu-hand" style={{ fontSize: '1.3rem', display: 'flex', alignItems: 'center', gap: 8 }}>
            <Mail size={18} aria-hidden="true" /> Email us
          </h3>
          <p className="gu-subtitle" style={{ margin: 0 }}>
            Prefer email? Reach the team at <strong>{SUPPORT_EMAIL}</strong>.
          </p>
          <a className="gu-btn gu-btn-outline" href={emailHref} style={{ alignSelf: 'flex-start' }}>
            <Mail size={16} aria-hidden="true" /> Email {SUPPORT_EMAIL}
          </a>
        </div>
      </div>
    </section>
  )
}
