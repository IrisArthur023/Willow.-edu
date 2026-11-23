import React, { useState, useEffect } from 'react'
import { useAuth } from '../../AuthContext'
import { studyApi } from '../../services/studyApi'
import { MessageSquare, Send, CheckCircle, AlertCircle, ExternalLink, Shield } from 'lucide-react'

export default function WhatsAppNotificationSection() {
  const { user } = useAuth()
  const userId = user?.uid || user?.id

  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [saveSuccess, setSaveSuccess] = useState('')

  const [config, setConfig] = useState({
    enabled: false,
    phone: '',
    provider: 'auto',
    notifyOverdue: true,
    notifyUpcoming: true,
    notifySchedule: true,
    dailySummary: true,
    accountSid: '',
    authToken: '',
    fromNumber: '',
    metaToken: '',
    phoneNumberId: '',
    webhookUrl: '',
  })

  // Test send state
  const [testSending, setTestSending] = useState(false)
  const [testResult, setTestResult] = useState(null)

  useEffect(() => {
    if (!userId) {
      setLoading(false)
      return
    }
    studyApi.getWhatsAppConfig(userId).then((cfg) => {
      if (cfg) setConfig(cfg)
      setLoading(false)
    })
  }, [userId])

  async function handleSave(e) {
    if (e) e.preventDefault()
    if (!userId) return
    setSaving(true)
    setSaveSuccess('')
    try {
      await studyApi.saveWhatsAppConfig(userId, config)
      setSaveSuccess('WhatsApp preferences saved successfully!')
      setTimeout(() => setSaveSuccess(''), 3500)
    } finally {
      setSaving(false)
    }
  }

  async function handleTestSend() {
    if (!config.phone.trim()) {
      setTestResult({
        success: false,
        message: 'Please enter a WhatsApp phone number with country code (e.g. +1234567890) first.',
      })
      return
    }

    setTestSending(true)
    setTestResult(null)
    try {
      const studentName = user?.username || user?.displayName || 'Student'
      const testMsg = `🌿 Willow App Alert:\nHi ${studentName}! Your WhatsApp notification service is connected successfully.\nYou will receive real-time alerts for overdue tasks, assignments, and schedule blocks.`
      
      const res = await studyApi.sendWhatsAppNotification(userId, {
        phone: config.phone,
        message: testMsg,
        provider: config.provider,
        configOverride: {
          accountSid: config.accountSid,
          authToken: config.authToken,
          fromNumber: config.fromNumber,
          metaToken: config.metaToken,
          phoneNumberId: config.phoneNumberId,
          webhookUrl: config.webhookUrl,
        },
      })

      if (res.success) {
        setTestResult({
          success: true,
          message: `Test notification sent via ${res.provider || 'WhatsApp API'}! Check your phone.`,
          sid: res.sid,
        })
      } else {
        setTestResult({
          success: false,
          fallback: res.fallback,
          waLink: res.waLink,
          message: res.error || 'Direct API delivery pending. You can send instantly via the WhatsApp link below.',
        })
      }
    } catch (err) {
      setTestResult({
        success: false,
        message: err.message || 'Failed to send WhatsApp test message.',
      })
    } finally {
      setTestSending(false)
    }
  }

  if (loading) {
    return (
      <div className="view-loading">
        <span className="spinner" />
      </div>
    )
  }

  return (
    <section className="settings-section-panel">
      <header className="section-panel-header">
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <MessageSquare size={22} style={{ color: 'var(--da-green, #7da87b)' }} />
          <h2>WhatsApp Notifications</h2>
        </div>
        <p className="section-panel-sub">
          Receive real-time alerts for overdue tasks, upcoming assignment deadlines, and daily study schedules straight to your WhatsApp.
        </p>
      </header>

      <form onSubmit={handleSave} className="settings-form">
        {/* Toggle & Phone Number */}
        <div className="settings-block">
          <h3>Contact & Activation</h3>
          <p className="section-note">
            Enable notifications to stay informed on deadlines and study blocks wherever you are.
          </p>

          <div className="form-group" style={{ marginBottom: 16 }}>
            <label style={{ display: 'flex', alignItems: 'center', gap: 10, cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={config.enabled}
                onChange={(e) => setConfig({ ...config, enabled: e.target.checked })}
                style={{ width: 18, height: 18, accentColor: 'var(--da-amber, #d4a373)' }}
              />
              <span style={{ fontWeight: 600, fontSize: '0.9rem' }}>Enable WhatsApp Notifications</span>
            </label>
          </div>

          <div className="form-group">
            <label htmlFor="wa-phone" className="form-label">WhatsApp Phone Number</label>
            <input
              id="wa-phone"
              type="tel"
              className="form-input"
              value={config.phone}
              onChange={(e) => setConfig({ ...config, phone: e.target.value })}
              placeholder="+1234567890 (include country code with +)"
              autoComplete="tel"
            />
            <p className="field-hint">
              Enter in full international format, e.g. +14155552671 or +447911123456.
            </p>
          </div>
        </div>

        {/* Triggers & Alert Types */}
        <div className="settings-block">
          <h3>Notification Types</h3>
          <p className="section-note">Choose which notifications Willow sends to your WhatsApp:</p>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 12, marginTop: 12 }}>
            <label style={{ display: 'flex', alignItems: 'center', gap: 10, cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={config.notifyOverdue}
                onChange={(e) => setConfig({ ...config, notifyOverdue: e.target.checked })}
                style={{ width: 16, height: 16, accentColor: 'var(--da-amber)' }}
              />
              <div>
                <strong style={{ fontSize: '0.85rem' }}>‼️ Overdue Task Alerts</strong>
                <p style={{ margin: 0, fontSize: '0.75rem', color: 'var(--text-2)' }}>
                  Alerts when tasks pass their deadline or the 24-hour completion overdue threshold.
                </p>
              </div>
            </label>

            <label style={{ display: 'flex', alignItems: 'center', gap: 10, cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={config.notifyUpcoming}
                onChange={(e) => setConfig({ ...config, notifyUpcoming: e.target.checked })}
                style={{ width: 16, height: 16, accentColor: 'var(--da-amber)' }}
              />
              <div>
                <strong style={{ fontSize: '0.85rem' }}>⏰ Upcoming Assignment Reminders</strong>
                <p style={{ margin: 0, fontSize: '0.75rem', color: 'var(--text-2)' }}>
                  Advance notice before assignment submission dates.
                </p>
              </div>
            </label>

            <label style={{ display: 'flex', alignItems: 'center', gap: 10, cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={config.notifySchedule}
                onChange={(e) => setConfig({ ...config, notifySchedule: e.target.checked })}
                style={{ width: 16, height: 16, accentColor: 'var(--da-amber)' }}
              />
              <div>
                <strong style={{ fontSize: '0.85rem' }}>🗓 Class & Study Block Reminders</strong>
                <p style={{ margin: 0, fontSize: '0.75rem', color: 'var(--text-2)' }}>
                  Pings before scheduled calendar study sessions and lectures start.
                </p>
              </div>
            </label>

            <label style={{ display: 'flex', alignItems: 'center', gap: 10, cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={config.dailySummary}
                onChange={(e) => setConfig({ ...config, dailySummary: e.target.checked })}
                style={{ width: 16, height: 16, accentColor: 'var(--da-amber)' }}
              />
              <div>
                <strong style={{ fontSize: '0.85rem' }}>☀️ Morning Daily Agenda</strong>
                <p style={{ margin: 0, fontSize: '0.75rem', color: 'var(--text-2)' }}>
                  A daily morning WhatsApp digest summarizing today's tasks and schedule.
                </p>
              </div>
            </label>
          </div>
        </div>

        {/* API Provider Settings */}
        <div className="settings-block">
          <h3>API Provider & Credentials <span className="badge-optional">configurable</span></h3>
          <p className="section-note">
            Willow supports Twilio WhatsApp API, Meta WhatsApp Cloud API, custom webhooks, or zero-config direct web links.
          </p>

          <div className="form-group">
            <label htmlFor="wa-provider" className="form-label">Provider Gateway</label>
            <select
              id="wa-provider"
              className="form-select"
              value={config.provider}
              onChange={(e) => setConfig({ ...config, provider: e.target.value })}
            >
              <option value="auto">Automatic (Twilio / Meta / Direct fallback)</option>
              <option value="twilio">Twilio WhatsApp API</option>
              <option value="meta">Meta WhatsApp Cloud API</option>
              <option value="webhook">Custom Webhook / HTTP Endpoint</option>
            </select>
          </div>

          {config.provider === 'twilio' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12, marginTop: 10 }}>
              <div className="form-group">
                <label className="form-label">Twilio Account SID</label>
                <input
                  type="text"
                  className="form-input"
                  placeholder="ACxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx"
                  value={config.accountSid}
                  onChange={(e) => setConfig({ ...config, accountSid: e.target.value })}
                />
              </div>
              <div className="form-group">
                <label className="form-label">Twilio Auth Token</label>
                <input
                  type="password"
                  className="form-input"
                  placeholder="Your Twilio auth token"
                  value={config.authToken}
                  onChange={(e) => setConfig({ ...config, authToken: e.target.value })}
                />
              </div>
              <div className="form-group">
                <label className="form-label">Twilio WhatsApp Number (From)</label>
                <input
                  type="text"
                  className="form-input"
                  placeholder="e.g. +14155238886 (sandbox default)"
                  value={config.fromNumber}
                  onChange={(e) => setConfig({ ...config, fromNumber: e.target.value })}
                />
              </div>
            </div>
          )}

          {config.provider === 'meta' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12, marginTop: 10 }}>
              <div className="form-group">
                <label className="form-label">Meta WhatsApp Cloud API Access Token</label>
                <input
                  type="password"
                  className="form-input"
                  placeholder="EAAB..."
                  value={config.metaToken}
                  onChange={(e) => setConfig({ ...config, metaToken: e.target.value })}
                />
              </div>
              <div className="form-group">
                <label className="form-label">Phone Number ID</label>
                <input
                  type="text"
                  className="form-input"
                  placeholder="e.g. 106540..."
                  value={config.phoneNumberId}
                  onChange={(e) => setConfig({ ...config, phoneNumberId: e.target.value })}
                />
              </div>
            </div>
          )}

          {config.provider === 'webhook' && (
            <div className="form-group" style={{ marginTop: 10 }}>
              <label className="form-label">Webhook URL</label>
              <input
                type="url"
                className="form-input"
                placeholder="https://your-domain.com/api/whatsapp-webhook"
                value={config.webhookUrl}
                onChange={(e) => setConfig({ ...config, webhookUrl: e.target.value })}
              />
            </div>
          )}

          <p className="field-hint" style={{ marginTop: 12 }}>
            <Shield size={12} style={{ display: 'inline', marginRight: 4 }} />
            If provider credentials are left blank, server-side `.env` variables or instant WhatsApp Web links are used.
          </p>
        </div>

        {/* Test Notification Action */}
        <div className="settings-block">
          <h3>Test Dispatch</h3>
          <p className="section-note">
            Send a sample WhatsApp message to verify that your phone number and gateway are communicating properly.
          </p>

          <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginTop: 10 }}>
            <button
              type="button"
              className="btn-primary"
              style={{ padding: '10px 18px', display: 'flex', alignItems: 'center', gap: 6 }}
              onClick={handleTestSend}
              disabled={testSending}
            >
              <Send size={14} />
              <span>{testSending ? 'Sending Test Message…' : 'Send Test WhatsApp Notification'}</span>
            </button>
          </div>

          {testResult && (
            <div
              style={{
                marginTop: 14,
                padding: '12px 16px',
                borderRadius: 6,
                background: testResult.success ? 'rgba(125, 168, 123, 0.12)' : 'rgba(214, 140, 120, 0.12)',
                border: `1px solid ${testResult.success ? 'var(--da-green, #7da87b)' : 'var(--da-rose, #d68c78)'}`,
                color: testResult.success ? 'var(--da-green, #7da87b)' : 'var(--da-rose, #d68c78)',
                fontSize: '0.82rem',
                display: 'flex',
                flexDirection: 'column',
                gap: 6,
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 600 }}>
                {testResult.success ? <CheckCircle size={15} /> : <AlertCircle size={15} />}
                <span>{testResult.message}</span>
              </div>

              {testResult.waLink && (
                <div style={{ marginTop: 4 }}>
                  <a
                    href={testResult.waLink}
                    target="_blank"
                    rel="noopener noreferrer"
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 4,
                      color: 'var(--da-amber, #d4a373)',
                      textDecoration: 'underline',
                      fontWeight: 500,
                    }}
                  >
                    Click to dispatch test notification directly in WhatsApp <ExternalLink size={12} />
                  </a>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer save */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 14, marginTop: 8 }}>
          <button type="submit" className="btn-primary" disabled={saving}>
            {saving ? 'Saving…' : 'Save WhatsApp Preferences'}
          </button>
          {saveSuccess && (
            <span style={{ color: 'var(--da-green, #7da87b)', fontSize: '0.85rem', fontWeight: 500 }}>
              ✓ {saveSuccess}
            </span>
          )}
        </div>
      </form>
    </section>
  )
}

