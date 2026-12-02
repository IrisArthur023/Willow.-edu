import { useCallback, useEffect, useState } from 'react'
import { Bell, CheckCircle, MessageCircle, Send } from 'lucide-react'
import { telegramApi } from '../../services/api'

export default function TelegramSection() {
  const [status, setStatus] = useState(null)
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')

  const refresh = useCallback(async () => {
    try { setStatus(await telegramApi.status()) } catch (err) { setError(err.message) }
  }, [])

  useEffect(() => { refresh() }, [refresh])

  async function createCode() {
    setBusy(true); setError(''); setMessage('')
    try {
      const result = await telegramApi.createPairingCode()
      setCode(result.code)
      setMessage('Send this one-time code to your Telegram bot as /start CODE. It expires in 10 minutes.')
    } catch (err) { setError(err.message) } finally { setBusy(false) }
  }

  async function sendTest() {
    setBusy(true); setError(''); setMessage('')
    try { await telegramApi.sendTest(); setMessage('Test notification sent. Check Telegram.') }
    catch (err) { setError(err.message) } finally { setBusy(false) }
  }

  return (
    <section className="settings-section-panel">
      <header className="section-panel-header">
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}><MessageCircle size={22} /><h2>Telegram Notifications</h2></div>
        <p className="section-panel-sub">Connect your Telegram account to receive Willow updates and notifications.</p>
      </header>
      <div className="settings-block">
        <h3>Account connection</h3>
        <p className="section-note">{status?.connected ? 'Telegram is connected to your account.' : 'Pair Telegram using a short-lived code. Your bot token stays on the server.'}</p>
        {!status?.connected && <button className="btn-primary" type="button" onClick={createCode} disabled={busy || !status?.configured}><Bell size={15} /> {busy ? 'Please wait…' : 'Generate connection code'}</button>}
        {!status?.configured && <p className="field-hint">The server administrator needs to configure the Telegram bot token and webhook secret.</p>}
        {code && <div role="status" style={{ marginTop: 14 }}><p>{message}</p><code style={{ fontSize: '1.1rem', userSelect: 'all' }}>/start {code}</code></div>}
        {status?.connected && <button className="btn-primary" type="button" onClick={sendTest} disabled={busy}><Send size={15} /> Send test notification</button>}
        {status?.connected && <p style={{ color: 'var(--da-green, #7da87b)' }}><CheckCircle size={15} /> Connected</p>}
        {message && !code && <p role="status">{message}</p>}
        {error && <p role="alert" style={{ color: 'var(--da-rose, #d68c78)' }}>{error}</p>}
        {code && <button type="button" className="btn-primary" style={{ marginTop: 12 }} onClick={refresh}>I have sent the code</button>}
      </div>
    </section>
  )
}
