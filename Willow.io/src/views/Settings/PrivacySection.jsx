import React, { useEffect, useState } from 'react'
import { useAuth } from '../../AuthContext'
import { studyApi } from '../../services/studyApi'
import { ShieldCheck, Download, Trash2, AlertTriangle, Calendar } from 'lucide-react'

export default function PrivacySection() {
  const { user } = useAuth()
  const [gcalConnected, setGcalConnected] = useState(false)
  const [calendarConsentOpen, setCalendarConsentOpen] = useState(false)
  const [calendarBusy, setCalendarBusy] = useState(false)
  const [lastSyncedAt, setLastSyncedAt] = useState(null)
  const [calendarMessage, setCalendarMessage] = useState('')
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false)
  const [deleteStatus, setDeleteStatus] = useState('')

  const userId = user?.uid || user?.id

  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    const callbackStatus = params.get('calendar')
    if (callbackStatus) {
      window.history.replaceState({}, '', window.location.pathname)
      setCalendarMessage(callbackStatus === 'connected' ? 'Google Calendar is connected.' : 'Calendar connection wasn’t completed. You can try again whenever you like.')
    }
    if (!userId) return
    studyApi.getCalendarConnectionStrict(userId).then(connection => {
      setGcalConnected(Boolean(connection?.connected && !connection?.tokenExpired && !connection?.expired))
      setLastSyncedAt(connection?.lastSyncedAt || null)
    }).catch(() => setCalendarMessage('Calendar status is temporarily unavailable.'))
  }, [userId])

  async function connectCalendar() {
    setCalendarBusy(true)
    setCalendarMessage('')
    try { await studyApi.connectCalendar(userId, window.location.pathname) }
    catch (error) { setCalendarMessage(error.message || 'Could not start Google Calendar connection.') }
    finally { setCalendarBusy(false) }
  }

  async function syncCalendar() {
    setCalendarBusy(true)
    setCalendarMessage('')
    try { await studyApi.syncGoogleCalendar(userId); setLastSyncedAt(new Date().toISOString()); setCalendarMessage('Calendar synced.') }
    catch (error) { setCalendarMessage(error.code === 'CALENDAR_TOKEN_EXPIRED' ? 'Calendar access expired. Reconnect to sync again.' : error.message || 'Sync failed. Try again.') }
    finally { setCalendarBusy(false) }
  }

  async function handleDeleteData() {
    if (!userId) return
    setDeleteStatus('deleting')
    await studyApi.deleteData(userId)
    setDeleteStatus('deleted')
    setTimeout(() => window.location.reload(), 1200)
  }

  return (
    <section className="settings-section-panel">
      <header className="section-panel-header">
        <h2>Privacy & data</h2>
        <p className="section-panel-sub">What Grove stores, for how long, and how to take it with you or delete it.</p>
      </header>

      {/* What is stored */}
      <div className="settings-block">
        <h3>What Grove stores</h3>
        <ul className="privacy-list">
          <li><strong>Study sessions</strong> — subject, duration, start time, and whether it came from the timer or was entered by hand. Kept until you delete them.</li>
          <li><strong>Spending records</strong> — category, amount (in minor currency units), date, and an optional private note. Kept until you delete them. <em>Never</em> visible in pods, leaderboards or any public page.</li>
          <li><strong>Study plan & preferences</strong> — your course, schedule, break style, currency and monthly budget. Editable any time in Profile.</li>
          <li><strong>Voice preferences</strong> — microphone and read-aloud toggle state, chosen voice and speed. Kept locally and synced to your account.</li>
          <li><strong>Research summaries</strong> — topic and the structured breakdown returned by the AI. Kept for your history sidebar. Delete at any time by clearing history.</li>
        </ul>
        <p className="section-note">
          Allowed analytics events are limited to: <code>settings_section_open</code> (section name only),{' '}
          <code>expense_added</code> (no amount), <code>session_logged</code> (minutes only).
          No spending amounts, budget figures, or expense notes are ever sent to analytics.
        </p>
      </div>

      {/* Privacy guarantee */}
      <div className="settings-block">
        <div className="privacy-badge-row">
          <ShieldCheck size={16} className="accent-icon" />
          <span>
            Your study time and spending data are <strong>strictly private</strong>. They are shown only in Settings, and are never sent to pods, leaderboards or any third party.
          </span>
        </div>
      </div>

      {/* Google Calendar */}
      <div className="settings-block">
        <h3>Google Calendar</h3>
        <p className="section-note">
          Grove can see your basic Google profile, read calendar event details, and check free/busy times to fit study around your plans. Access is read-only: Grove cannot change your calendar. Authorization and tokens stay on the server.
        </p>
        <div className="calendar-status-box">
          <div className="cal-status-info">
            <Calendar size={17} />
            <div>
              <strong>Status: {gcalConnected ? 'Connected (read-only)' : 'Not connected'}</strong>
              <p>{lastSyncedAt ? `Last synced ${new Date(lastSyncedAt).toLocaleString()}` : 'Tokens remain on the server.'}</p>
            </div>
          </div>
          {gcalConnected ? (
            <>
            <button type="button" className="btn-danger-outline"
              onClick={async () => { if (!window.confirm('Disconnect Google Calendar?')) return; setCalendarBusy(true); try { await studyApi.disconnectCalendar(userId); setGcalConnected(false); setLastSyncedAt(null) } catch (error) { setCalendarMessage(error.message) } finally { setCalendarBusy(false) } }} disabled={calendarBusy}>
              Disconnect calendar
            </button>
            <button type="button" className="btn-secondary" onClick={syncCalendar} disabled={calendarBusy}>{calendarBusy ? 'Syncing…' : 'Sync now'}</button>
            </>
          ) : (
            <button type="button" className="btn-secondary" onClick={() => setCalendarConsentOpen(true)} disabled={calendarBusy}>
              Connect Google Calendar
            </button>
          )}
        </div>
        {calendarMessage && <p className="section-note" role="status">{calendarMessage}</p>}
        {calendarConsentOpen && <div className="calendar-consent-panel" role="dialog" aria-labelledby="calendar-consent-title" aria-modal="true">
          <h4 id="calendar-consent-title">What Grove asks Google for</h4>
          <p>Your name, email, and profile; read-only event details so Grove can show your schedule; and free/busy times to find open study blocks. Grove cannot create, edit, or delete events. Your backend handles Google’s authorization and stores tokens securely.</p>
          <div><button type="button" className="btn-ghost" onClick={() => setCalendarConsentOpen(false)}>Cancel</button><button type="button" className="btn-primary" onClick={connectCalendar} disabled={calendarBusy}>{calendarBusy ? 'Connecting…' : 'Continue to Google'}</button></div>
        </div>}
      </div>

      {/* Export & delete */}
      <div className="settings-block">
        <h3>Your data rights</h3>
        <div className="data-rights-actions">
          <button type="button" className="btn-secondary"
            onClick={() => studyApi.exportData(userId)}>
            <Download size={14} /> Export all my data (JSON)
          </button>
          <button type="button" className="btn-danger-outline"
            onClick={() => setShowDeleteConfirm(true)}>
            <Trash2 size={14} /> Delete all my data
          </button>
        </div>

        {showDeleteConfirm && (
          <div className="delete-confirm-box" role="alert">
            <AlertTriangle size={17} className="danger-icon" />
            <div>
              <strong>Are you sure?</strong>
              <p>This permanently deletes your study sessions, spending records, budget, and onboarding answers from the server.</p>
              <div className="confirm-btns">
                <button type="button" className="btn-ghost" onClick={() => setShowDeleteConfirm(false)}>Cancel</button>
                <button type="button" className="btn-danger"
                  onClick={handleDeleteData}
                  disabled={deleteStatus === 'deleting'}>
                  {deleteStatus === 'deleting' ? 'Deleting…' : 'Yes, delete everything'}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </section>
  )
}
