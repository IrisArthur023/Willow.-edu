import { useEffect, useState } from 'react'
import { ArrowDownToLine, Link2, Unplug } from 'lucide-react'
import { useAuth } from '../../AuthContext'
import { studyApi } from '../../services/studyApi'

export default function NotionSection() {
  const { user } = useAuth()
  const userId = user?.uid || user?.id
  const [apiKey, setApiKey] = useState('')
  const [databaseId, setDatabaseId] = useState('')
  const [workspaceName, setWorkspaceName] = useState('')
  const [connected, setConnected] = useState(false)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')

  useEffect(() => {
    let active = true
    studyApi.notionStatus(userId)
      .then(status => {
        if (!active) return
        setConnected(Boolean(status.connected))
        setWorkspaceName(status.workspaceName || '')
      })
      .catch(requestError => { if (active) setError(requestError.message || 'Unable to load Notion status.') })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [userId])

  async function connect(event) {
    event.preventDefault()
    setBusy(true); setError(''); setMessage('')
    try {
      const result = await studyApi.notionConnect(userId, { apiKey, databaseId })
      setApiKey('')
      setConnected(true)
      setWorkspaceName(result.workspaceName || 'Notion workspace')
      setMessage('Notion connected. Your key is stored encrypted on the server.')
    } catch (requestError) {
      setError(requestError.message || 'Unable to connect Notion.')
    } finally { setBusy(false) }
  }

  async function disconnect() {
    setBusy(true); setError(''); setMessage('')
    try {
      await studyApi.notionDisconnect(userId)
      setConnected(false); setWorkspaceName(''); setDatabaseId('')
      setMessage('Notion disconnected.')
    } catch (requestError) {
      setError(requestError.message || 'Unable to disconnect Notion.')
    } finally { setBusy(false) }
  }

  async function importNotes() {
    setBusy(true); setError(''); setMessage('')
    try {
      const result = await studyApi.notionImport(userId)
      setMessage(`Imported ${result.count || 0} ${result.count === 1 ? 'note' : 'notes'} from Notion.`)
    } catch (requestError) {
      setError(requestError.message || 'Unable to import notes from Notion.')
    } finally { setBusy(false) }
  }

  return (
    <section className="settings-section-panel">
      <header className="section-panel-header">
        <h2>Notion</h2>
        <p className="section-panel-sub">Connect your own Notion integration to export Willow notes and import database pages.</p>
      </header>

      <div className="settings-block">
        {loading ? <p className="field-hint">Checking connection…</p> : connected ? (
          <p className="notion-connection-status" role="status"><Link2 size={16} aria-hidden="true" /> Connected to {workspaceName || 'Notion workspace'}</p>
        ) : <p className="field-hint">Not connected.</p>}

        {!connected && (
          <>
            <form onSubmit={connect}>
              <div className="form-group">
                <label htmlFor="notion-api-key" className="form-label">Internal integration key</label>
                <input id="notion-api-key" className="form-input" type="password" value={apiKey} onChange={event => setApiKey(event.target.value)} autoComplete="off" placeholder="secret_… or ntn_…" required />
              </div>
              <div className="form-group">
                <label htmlFor="notion-database-id" className="form-label">Database ID</label>
                <input id="notion-database-id" className="form-input" type="text" value={databaseId} onChange={event => setDatabaseId(event.target.value)} autoComplete="off" placeholder="32-character database ID" required />
              </div>
              <p className="field-hint">Create an integration at <a href="https://www.notion.so/my-integrations" target="_blank" rel="noreferrer">notion.so/my-integrations</a>, then share your database with it via ••• → Connections. Copy the database ID from its URL.</p>
              <div className="settings-actions">
                <button type="submit" className="btn-primary" disabled={busy || loading}><Link2 size={15} aria-hidden="true" /> {busy ? 'Connecting…' : 'Connect Notion'}</button>
              </div>
            </form>
          </>
        )}

        {connected && (
          <div className="settings-actions">
            <button type="button" className="btn-secondary" onClick={importNotes} disabled={busy}><ArrowDownToLine size={15} aria-hidden="true" /> {busy ? 'Working…' : 'Import notes from Notion'}</button>
            <button type="button" className="btn-secondary" onClick={disconnect} disabled={busy}><Unplug size={15} aria-hidden="true" /> Disconnect</button>
          </div>
        )}
        {error && <p className="notion-integration-error" role="alert">{error}</p>}
        {message && <p className="field-hint" role="status">{message}</p>}
      </div>
    </section>
  )
}
