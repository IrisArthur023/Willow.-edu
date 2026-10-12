import React, { useState } from 'react'
import { useAuth } from '../../AuthContext'
import { studyApi } from '../../services/studyApi'
import { ShieldCheck, Download, Trash2, AlertTriangle, Calendar } from 'lucide-react'

export default function PrivacySection() {
  const { user } = useAuth()
  const [gcalConnected, setGcalConnected] = useState(false)
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false)
  const [deleteStatus, setDeleteStatus] = useState('')

  const userId = user?.uid || user?.id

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
        <p className="section-panel-sub">What Willow stores, for how long, and how to take it with you or delete it.</p>
      </header>

      {/* What is stored */}
      <div className="settings-block">
        <h3>What Willow stores</h3>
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
          Willow requests only the <code>calendar.freebusy</code> scope to detect free study windows, without reading event titles or details. OAuth tokens remain on the server.
        </p>
        <div className="calendar-status-box">
          <div className="cal-status-info">
            <Calendar size={17} />
            <div>
              <strong>Status: {gcalConnected ? 'Connected (freebusy only)' : 'Not connected'}</strong>
              <p>No event titles or details are ever read.</p>
            </div>
          </div>
          {gcalConnected ? (
            <button type="button" className="btn-danger-outline"
              onClick={async () => { await studyApi.disconnectCalendar(userId); setGcalConnected(false) }}>
              Disconnect calendar
            </button>
          ) : (
            <button type="button" className="btn-secondary"
              onClick={async () => { await studyApi.connectCalendar(userId); setGcalConnected(true) }}>
              Connect free/busy
            </button>
          )}
        </div>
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
