import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'wouter'
import {
  ArrowRight,
  Check,
  CheckCircle2,
  ExternalLink,
  Link2,
  ListFilter,
  Lock,
  MessageSquare,
  RefreshCw,
  Reply,
  Send,
  Unlink,
  X,
} from 'lucide-react'
import { SiNotion } from '@icons-pack/react-simple-icons'
import { notionApi } from '../../services/api'
import '../featureStyles.css'
import './notion.css'

const STATUS_LABELS = {
  notes_ready: 'Notes ready',
  summary_in_progress: 'Summarizing…',
  transcription_in_progress: 'Transcribing…',
  transcription_paused: 'Paused',
  transcription_not_started: 'Not started',
  transcription_failed: 'Transcription failed',
}

function describeOAuthFeedback(statusParam, errorParam) {
  if (statusParam === 'connected') {
    return { tone: 'success', text: 'Notion workspace connected. Loading your AI meeting notes…' }
  }
  if (statusParam === 'cancelled') {
    return { tone: 'neutral', text: 'Notion authorization was cancelled. No tokens were saved.' }
  }
  if (statusParam === 'error') {
    return { tone: 'error', text: `Notion connection failed (${errorParam || 'unknown_error'}). Check your redirect URI and server env vars.` }
  }
  return null
}

function formatDateTime(value) {
  if (!value) return ''
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return String(value)
  return d.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  })
}

function groupCommentsByDiscussion(comments) {
  const threads = new Map()
  for (const comment of comments) {
    const key = comment.discussionId || comment.id
    if (!threads.has(key)) threads.set(key, [])
    threads.get(key).push(comment)
  }
  return Array.from(threads.entries()).map(([discussionId, items]) => ({
    discussionId,
    items,
  }))
}

export default function NotionMeetingNotesView() {
  const [oauthConfigured, setOauthConfigured] = useState(null)
  const [oauthAuthorizationUrl, setOauthAuthorizationUrl] = useState('')
  const [oauthRedirectUri, setOauthRedirectUri] = useState('')
  const [connection, setConnection] = useState({ connected: false })
  const [oauthNotice, setOauthNotice] = useState(() => {
    const params = new URLSearchParams(window.location.search)
    return describeOAuthFeedback(params.get('notion'), params.get('notionError'))
  })
  const [oauthBusy, setOauthBusy] = useState(false)
  const [devSetupOpen, setDevSetupOpen] = useState(false)

  // Meeting notes list state
  const [notes, setNotes] = useState([])
  const [notesHasMore, setNotesHasMore] = useState(false)
  const [notesNextBefore, setNotesNextBefore] = useState(null)
  const [notesLoading, setNotesLoading] = useState(false)
  const [notesError, setNotesError] = useState('')
  const [filterText, setFilterText] = useState('')

  // URI import
  const [importUri, setImportUri] = useState('')
  const [importing, setImporting] = useState(false)

  // Selected note detail & transcript
  const [selectedNoteId, setSelectedNoteId] = useState('')
  const [detail, setDetail] = useState(null)
  const [detailTab, setDetailTab] = useState('transcript')
  const [detailLoading, setDetailLoading] = useState(false)
  const [detailError, setDetailError] = useState('')

  // Comments
  const [comments, setComments] = useState([])
  const [commentsHasMore, setCommentsHasMore] = useState(false)
  const [commentsNextCursor, setCommentsNextCursor] = useState(null)
  const [commentsLoading, setCommentsLoading] = useState(false)
  const [commentsError, setCommentsError] = useState('')
  const [newCommentBody, setNewCommentBody] = useState('')
  const [attributionType, setAttributionType] = useState('user')
  const [customAuthorName, setCustomAuthorName] = useState('')
  const [replyTargetDiscussionId, setReplyTargetDiscussionId] = useState('')
  const [replyBody, setReplyBody] = useState('')
  const [postingComment, setPostingComment] = useState(false)

  const loadComments = useCallback(async (targetId, { append = false, cursor = '' } = {}) => {
    if (!targetId) return
    setCommentsLoading(true)
    setCommentsError('')
    try {
      const data = await notionApi.listComments({ blockId: targetId, cursor, pageSize: 50 })
      setComments(prev => (append ? [...prev, ...(data.results || [])] : (data.results || [])))
      setCommentsHasMore(Boolean(data.hasMore))
      setCommentsNextCursor(data.nextCursor || null)
    } catch (err) {
      setCommentsError(err.message)
      if (!append) setComments([])
    } finally {
      setCommentsLoading(false)
    }
  }, [])

  const selectMeetingNote = useCallback(async (noteId) => {
    if (!noteId) return
    setSelectedNoteId(noteId)
    setDetailLoading(true)
    setDetailError('')
    setReplyTargetDiscussionId('')
    setReplyBody('')
    try {
      const data = await notionApi.getMeetingNote(noteId)
      setDetail(data)
      if (!data.transcript?.length && data.summary?.length) setDetailTab('summary')
      else setDetailTab('transcript')
      const commentTarget = data.note?.commentTargetId || data.note?.id
      if (commentTarget) {
        await loadComments(commentTarget)
      }
    } catch (err) {
      setDetailError(err.message)
      setDetail(null)
    } finally {
      setDetailLoading(false)
    }
  }, [loadComments])

  const loadMeetingNotes = useCallback(async ({ append = false, before = '' } = {}) => {
    setNotesLoading(true)
    setNotesError('')
    try {
      const data = await notionApi.listMeetingNotes({ limit: 50, before })
      const incoming = data.results || []
      setNotes(prev => {
        if (!append) return incoming
        const seen = new Set(prev.map(item => item.id))
        return [...prev, ...incoming.filter(item => !seen.has(item.id))]
      })
      setNotesHasMore(Boolean(data.hasMore))
      setNotesNextBefore(data.nextBefore || null)
      if (!append && incoming.length > 0) {
        selectMeetingNote(incoming[0].id)
      }
    } catch (err) {
      setNotesError(err.message)
    } finally {
      setNotesLoading(false)
    }
  }, [selectMeetingNote])

  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    if (params.has('notion') || params.has('notionError')) {
      params.delete('notion')
      params.delete('notionError')
      const nextSearch = params.toString()
      window.history.replaceState({}, '', `${window.location.pathname}${nextSearch ? `?${nextSearch}` : ''}`)
    }

    notionApi.connection()
      .then(result => {
        setOauthConfigured(Boolean(result.oauthConfigured))
        setOauthAuthorizationUrl(result.authorizationUrl || '')
        setOauthRedirectUri(result.redirectUri || '')
        const conn = result.connection || { connected: false }
        setConnection(conn)
        if (conn.connected && !conn.needsReauth) {
          loadMeetingNotes()
        }
      })
      .catch(err => {
        setOauthConfigured(false)
        setOauthNotice({ tone: 'error', text: err.message })
      })
  }, [loadMeetingNotes])

  async function handleConnect() {
    setOauthBusy(true)
    setOauthNotice(null)
    try {
      const result = await notionApi.connect('/notion')
      if (!result?.authorizationUrl) throw new Error('Server did not return a Notion authorization URL.')
      window.location.assign(result.authorizationUrl)
    } catch (err) {
      setOauthBusy(false)
      setOauthNotice({ tone: 'error', text: err.message })
    }
  }

  async function handleTestConnection() {
    setOauthBusy(true)
    setOauthNotice(null)
    try {
      const result = await notionApi.testConnection()
      setConnection(result.connection || { connected: true })
      setOauthNotice({ tone: 'success', text: `Verified connection to "${result.bot?.workspaceName || result.connection?.workspaceName || 'Notion workspace'}".` })
      loadMeetingNotes()
    } catch (err) {
      setOauthNotice({ tone: 'error', text: err.message })
      if (err.status === 401) {
        setConnection(prev => ({ ...prev, needsReauth: true }))
      }
    } finally {
      setOauthBusy(false)
    }
  }

  async function handleDisconnect() {
    setOauthBusy(true)
    try {
      await notionApi.disconnect()
      setConnection({ connected: false })
      setNotes([])
      setDetail(null)
      setComments([])
      setSelectedNoteId('')
      setOauthNotice({ tone: 'neutral', text: 'Notion workspace disconnected and tokens deleted.' })
    } catch (err) {
      setOauthNotice({ tone: 'error', text: err.message })
    } finally {
      setOauthBusy(false)
    }
  }

  async function handleImportByUri(event) {
    event.preventDefault()
    if (!importUri.trim() || importing) return
    setImporting(true)
    setNotesError('')
    try {
      const { meetingNote } = await notionApi.importMeetingNote(importUri.trim())
      if (meetingNote?.id) {
        setNotes(prev => [meetingNote, ...prev.filter(item => item.id !== meetingNote.id)])
        setImportUri('')
        await selectMeetingNote(meetingNote.id)
      }
    } catch (err) {
      setNotesError(err.message)
    } finally {
      setImporting(false)
    }
  }

  async function handlePostNewComment(event) {
    event.preventDefault()
    const body = newCommentBody.trim()
    if (!body || !detail?.note || postingComment) return
    setPostingComment(true)
    setCommentsError('')
    try {
      const targetPayload = detail.note.parentPageId
        ? { pageId: detail.note.parentPageId }
        : { blockId: detail.note.id }
      const { comment } = await notionApi.createComment({
        ...targetPayload,
        body,
        displayNameType: attributionType,
        customDisplayName: customAuthorName,
      })
      setComments(prev => [...prev, comment])
      setNewCommentBody('')
    } catch (err) {
      setCommentsError(err.message)
    } finally {
      setPostingComment(false)
    }
  }

  async function handlePostReply(event, discussionId) {
    event.preventDefault()
    const body = replyBody.trim()
    if (!body || !discussionId || postingComment) return
    setPostingComment(true)
    setCommentsError('')
    try {
      const { comment } = await notionApi.createComment({
        discussionId,
        body,
        displayNameType: attributionType,
        customDisplayName: customAuthorName,
      })
      setComments(prev => [...prev, comment])
      setReplyBody('')
      setReplyTargetDiscussionId('')
    } catch (err) {
      setCommentsError(err.message)
    } finally {
      setPostingComment(false)
    }
  }

  const visibleNotes = useMemo(() => {
    const q = filterText.trim().toLowerCase()
    if (!q) return notes
    return notes.filter(item => item.title.toLowerCase().includes(q))
  }, [notes, filterText])

  const discussionThreads = useMemo(() => groupCommentsByDiscussion(comments), [comments])
  const activeLines = detail ? (detail[detailTab] || []) : []
  const isConnected = Boolean(connection.connected && !connection.needsReauth)
  const currentStep = !isConnected ? 1 : detail ? 3 : 2

  return (
    <main className="feature-page notion-page">
      {/* Breadcrumb matching reference */}
      <nav className="notion-breadcrumb" aria-label="Breadcrumb">
        <Link href="/settings/profile">Settings</Link>
        <span aria-hidden="true">/</span>
        <Link href="/settings/profile">Connected apps</Link>
        <span aria-hidden="true">/</span>
        <span className="notion-breadcrumb-current">Notion</span>
      </nav>

      {/* Hero header with white rounded Notion tile */}
      <header className="notion-hero">
        <div className="notion-hero-badge" aria-hidden="true">
          <SiNotion size={34} color="var(--overlay-dark)" />
        </div>
        <div className="notion-hero-copy">
          <h1>{isConnected ? 'Notion Workspace' : 'Connect Notion'}</h1>
          <p>
            Bring your tasks, projects and meeting notes into Willow, so everything you plan lives in one place.
          </p>
        </div>
      </header>

      {/* Reference 2-column setup & control grid */}
      <section className="notion-setup-grid" aria-label="Notion connection setup">
        <div className="notion-setup-left">
          <div className="notion-step-card">
            <div className="notion-step-progress-row">
              <span>Step {currentStep} of 3</span>
              <div className="notion-step-bars" aria-hidden="true">
                {[1, 2, 3].map(stepNum => (
                  <span
                    key={stepNum}
                    className={`notion-step-bar${stepNum <= currentStep ? ' is-filled' : ''}`}
                  />
                ))}
              </div>
            </div>

            {!isConnected ? (
              <>
                <h2 className="notion-card-heading">Connect your workspace</h2>
                <p className="notion-card-lead">
                  Notion will ask which pages and databases to share with Willow. You pick them there, and Willow only sees what you choose.
                </p>

                <ul className="notion-perm-list">
                  <li className="is-allowed">
                    <Check size={15} aria-hidden="true" />
                    <span>See the pages and databases you share</span>
                  </li>
                  <li className="is-allowed">
                    <Check size={15} aria-hidden="true" />
                    <span>Read meeting notes, transcripts, summaries and comments</span>
                  </li>
                  <li className="is-restricted">
                    <X size={15} aria-hidden="true" />
                    <span>Willow can&apos;t edit, create or delete anything in Notion</span>
                  </li>
                </ul>

                <div className="notion-step-actions">
                  <button
                    type="button"
                    className="notion-btn-sage"
                    onClick={handleConnect}
                    disabled={oauthBusy || oauthConfigured === false}
                  >
                    <Link2 size={15} aria-hidden="true" />
                    <span>{connection.needsReauth ? 'Reconnect Notion' : 'Connect Notion'}</span>
                  </button>
                  <Link href="/settings/profile" className="notion-btn-ghost">
                    Not now
                  </Link>
                </div>

                <p className="notion-step-caption">
                  {oauthConfigured === false
                    ? 'Set NOTION_CLIENT_ID, NOTION_CLIENT_SECRET, and NOTION_REDIRECT_URI on the server to enable OAuth.'
                    : 'You will move to Notion to sign in, then come straight back here.'}
                </p>
              </>
            ) : (
              <>
                <h2 className="notion-card-heading">Workspace connected</h2>
                <p className="notion-oauth-meta">
                  <CheckCircle2 size={15} aria-hidden="true" />
                  <span>
                    Connected to <strong>{connection.workspaceName || 'Notion Workspace'}</strong>
                    {connection.ownerName ? ` (${connection.ownerName})` : ''}
                  </span>
                </p>

                <div className="notion-step-actions">
                  <button
                    type="button"
                    className="notion-btn-sage"
                    onClick={() => loadMeetingNotes()}
                    disabled={notesLoading || oauthBusy}
                  >
                    <RefreshCw size={14} className={notesLoading ? 'notion-spin-icon' : ''} aria-hidden="true" />
                    <span>Sync Notes</span>
                  </button>
                  <button
                    type="button"
                    className="notion-btn-ghost"
                    onClick={handleTestConnection}
                    disabled={oauthBusy}
                  >
                    <span>Test Auth</span>
                  </button>
                  <button
                    type="button"
                    className="notion-btn-ghost danger"
                    onClick={handleDisconnect}
                    disabled={oauthBusy}
                  >
                    <Unlink size={14} aria-hidden="true" />
                    <span>Disconnect</span>
                  </button>
                </div>

                <form className="notion-uri-import" onSubmit={handleImportByUri}>
                  <input
                    type="text"
                    value={importUri}
                    onChange={event => setImportUri(event.target.value)}
                    placeholder="Paste a Notion meeting note URL or block/page ID to import directly…"
                    aria-label="Notion meeting note URI"
                  />
                  <button type="submit" className="notion-btn-ghost" disabled={importing || !importUri.trim()}>
                    {importing ? 'Importing…' : 'Import by URI'}
                  </button>
                </form>
              </>
            )}

            {oauthNotice && (
              <p className={`notion-oauth-notice ${oauthNotice.tone}`} role={oauthNotice.tone === 'error' ? 'alert' : 'status'}>
                {oauthNotice.text}
              </p>
            )}
          </div>

          {/* Upcoming step rows matching reference */}
          <div className="notion-upcoming-steps">
            <div className={`notion-upcoming-row${currentStep >= 2 ? ' is-reached' : ''}`}>
              <span className="notion-step-circle" aria-hidden="true">
                {currentStep > 2 ? <Check size={12} /> : '2'}
              </span>
              <div>
                <h3>Choose a meeting note</h3>
                <p>Pick a shared Notion AI meeting note or import one by its link.</p>
              </div>
            </div>

            <div className={`notion-upcoming-row${currentStep >= 3 ? ' is-reached' : ''}`}>
              <span className="notion-step-circle" aria-hidden="true">3</span>
              <div>
                <h3>Inspect transcript &amp; comments</h3>
                <p>Read the transcript, summary, notes and reply to workspace threads.</p>
              </div>
            </div>
          </div>
        </div>

        {/* Right column info cards matching reference */}
        <div className="notion-setup-right">
          <div className="notion-info-card">
            <h2 className="notion-card-heading">You stay in control</h2>
            <ul className="notion-control-list">
              <li>
                <Lock size={15} aria-hidden="true" />
                <span>
                  <strong>Read only.</strong> Your Notion stays exactly as you left it.
                </span>
              </li>
              <li>
                <ListFilter size={15} aria-hidden="true" />
                <span>
                  <strong>You choose the pages.</strong> Anything you don&apos;t share stays invisible to Willow.
                </span>
              </li>
              <li>
                <ArrowRight size={15} aria-hidden="true" />
                <span>
                  <strong>Disconnect any time.</strong> Willow then deletes what it saved from Notion.
                </span>
              </li>
            </ul>
          </div>

          <div className="notion-info-card">
            <h2 className="notion-card-heading">What you will see</h2>
            <p className="notion-card-lead" style={{ marginBottom: 0 }}>
              Notion meeting notes join your workspace with transcripts, summaries and attendee details, and discussion comments stay right beside each note.
            </p>
          </div>

          <div className="notion-dev-setup">
            <button
              type="button"
              className="notion-dev-toggle"
              aria-expanded={devSetupOpen}
              onClick={() => setDevSetupOpen(prev => !prev)}
            >
              Developer setup
            </button>
            {devSetupOpen && (
              <div className="notion-dev-panel">
                <p>
                  OAuth status: <strong>{oauthConfigured ? 'Configured' : oauthConfigured === false ? 'Not configured' : 'Checking…'}</strong>
                </p>
                {oauthRedirectUri && (
                  <p>
                    Redirect URI: <code>{oauthRedirectUri}</code>
                  </p>
                )}
                {oauthAuthorizationUrl && (
                  <p style={{ wordBreak: 'break-all' }}>
                    Authorization URL: <code>{oauthAuthorizationUrl}</code>
                  </p>
                )}
                <p>
                  Configure <code>NOTION_CLIENT_ID</code>, <code>NOTION_CLIENT_SECRET</code>, <code>NOTION_AUTHORIZATION_URL</code>, and <code>NOTION_REDIRECT_URI</code> in <code>server/.env</code>.
                </p>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Connected AI Meeting Notes Explorer */}
      {isConnected && (
        <section className="notion-meeting-workspace" aria-label="AI Meeting Notes Explorer">
          <aside className="notion-notes-sidebar">
            <div className="notion-sidebar-head">
              <h3>AI Meeting Notes</h3>
              <span>{notes.length}</span>
            </div>

            <input
              type="search"
              className="notion-notes-filter"
              value={filterText}
              onChange={event => setFilterText(event.target.value)}
              placeholder="Filter loaded notes…"
              aria-label="Filter meeting notes"
            />

            {notesError && <p className="notion-oauth-notice error" role="alert">{notesError}</p>}

            <div className="notion-notes-list">
              {notesLoading && notes.length === 0 ? (
                <p className="notion-muted-empty">Querying Notion meeting notes…</p>
              ) : visibleNotes.length === 0 ? (
                <p className="notion-muted-empty">No AI meeting notes returned yet. Share a meeting note with this integration or paste its Notion URI above.</p>
              ) : (
                visibleNotes.map(item => (
                  <button
                    key={item.id}
                    type="button"
                    className={`notion-note-item ${selectedNoteId === item.id ? 'active' : ''}`}
                    onClick={() => selectMeetingNote(item.id)}
                  >
                    <strong>{item.title}</strong>
                    <div className="notion-note-item-meta">
                      <span>{STATUS_LABELS[item.status] || item.status}</span>
                      <span>{formatDateTime(item.calendarEvent?.start_time || item.lastEditedTime)}</span>
                    </div>
                  </button>
                ))
              )}
            </div>

            {notesHasMore && notesNextBefore && (
              <button
                type="button"
                className="notion-btn-ghost"
                onClick={() => loadMeetingNotes({ append: true, before: notesNextBefore })}
                disabled={notesLoading}
              >
                {notesLoading ? 'Loading…' : 'Load older meeting notes'}
              </button>
            )}
          </aside>

          <div className="notion-note-detail-pane">
            {detailLoading ? (
              <div className="notion-detail-empty">Loading transcript and summary from Notion…</div>
            ) : detailError ? (
              <div className="notion-oauth-notice error" role="alert">{detailError}</div>
            ) : !detail ? (
              <div className="notion-detail-empty">Select an AI meeting note on the left (or import one by URI) to inspect its transcript and comments.</div>
            ) : (
              <>
                <header className="notion-detail-header">
                  <div>
                    <div className="notion-detail-badges">
                      <span className="notion-badge">{STATUS_LABELS[detail.note.status] || detail.note.status}</span>
                      {detail.note.calendarEvent?.attendees?.length > 0 && (
                        <span className="notion-badge">{detail.note.calendarEvent.attendees.length} attendees</span>
                      )}
                    </div>
                    <h2>{detail.note.title}</h2>
                    <p className="notion-detail-time">
                      {detail.note.calendarEvent?.start_time
                        ? `Meeting: ${formatDateTime(detail.note.calendarEvent.start_time)}`
                        : `Updated: ${formatDateTime(detail.note.lastEditedTime)}`}
                    </p>
                  </div>
                  {detail.note.notionUrl && (
                    <a className="notion-btn-ghost" href={detail.note.notionUrl} target="_blank" rel="noreferrer">
                      <span>Open in Notion</span>
                      <ExternalLink size={13} />
                    </a>
                  )}
                </header>

                <div className="notion-tabs" role="tablist" aria-label="Meeting note sections">
                  {[
                    { id: 'transcript', label: `Transcript (${detail.transcript?.length || 0})` },
                    { id: 'summary', label: `Summary (${detail.summary?.length || 0})` },
                    { id: 'notes', label: `Notes (${detail.notes?.length || 0})` },
                  ].map(tab => (
                    <button
                      key={tab.id}
                      type="button"
                      role="tab"
                      aria-selected={detailTab === tab.id}
                      className={`notion-tab-btn ${detailTab === tab.id ? 'active' : ''}`}
                      onClick={() => setDetailTab(tab.id)}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>

                <div className="notion-transcript-box" role="tabpanel">
                  {activeLines.length === 0 ? (
                    <p className="notion-muted-empty">No content blocks in this {detailTab} section yet.</p>
                  ) : (
                    activeLines.map(line => (
                      <p
                        key={line.id}
                        className={`notion-block-line type-${line.type}`}
                        style={{ paddingLeft: `${line.depth * 16}px` }}
                      >
                        {line.type === 'divider' ? '—' : line.text}
                      </p>
                    ))
                  )}
                </div>

                <section className="notion-comments-panel" aria-label="Meeting note comments">
                  <div className="notion-comments-head">
                    <h3><MessageSquare size={15} /> Comments ({comments.length})</h3>
                    <div className="notion-attribution-picker">
                      <label htmlFor="comment-attribution">Post as:</label>
                      <select
                        id="comment-attribution"
                        value={attributionType}
                        onChange={event => setAttributionType(event.target.value)}
                      >
                        <option value="user">My Notion account (user)</option>
                        <option value="integration">Integration name</option>
                        <option value="custom">Custom label</option>
                      </select>
                      {attributionType === 'custom' && (
                        <input
                          type="text"
                          value={customAuthorName}
                          onChange={event => setCustomAuthorName(event.target.value)}
                          placeholder="Custom author name"
                          maxLength={80}
                          aria-label="Custom author name"
                        />
                      )}
                    </div>
                  </div>

                  {commentsError && <p className="notion-oauth-notice error" role="alert">{commentsError}</p>}

                  <form className="notion-comment-form" onSubmit={handlePostNewComment}>
                    <textarea
                      value={newCommentBody}
                      onChange={event => setNewCommentBody(event.target.value)}
                      placeholder="Add a top-level comment on this meeting note (supports Notion Markdown)…"
                      rows={2}
                      maxLength={2000}
                    />
                    <button type="submit" className="notion-btn-sage" disabled={postingComment || !newCommentBody.trim()}>
                      <Send size={13} />
                      <span>Comment</span>
                    </button>
                  </form>

                  <div className="notion-threads-list">
                    {commentsLoading && comments.length === 0 ? (
                      <p className="notion-muted-empty">Loading comments…</p>
                    ) : discussionThreads.length === 0 ? (
                      <p className="notion-muted-empty">No comments on this note yet.</p>
                    ) : (
                      discussionThreads.map(thread => (
                        <article className="notion-thread-card" key={thread.discussionId}>
                          {thread.items.map(item => (
                            <div className="notion-comment-item" key={item.id}>
                              <div className="notion-comment-meta">
                                <strong>{item.displayName?.resolved_name || item.createdBy?.id || 'Notion user'}</strong>
                                <span className="notion-attr-tag">{item.displayName?.type || 'user'}</span>
                                <time>{formatDateTime(item.createdTime)}</time>
                              </div>
                              <p>{item.text}</p>
                            </div>
                          ))}

                          {replyTargetDiscussionId === thread.discussionId ? (
                            <form className="notion-reply-form" onSubmit={event => handlePostReply(event, thread.discussionId)}>
                              <input
                                type="text"
                                value={replyBody}
                                onChange={event => setReplyBody(event.target.value)}
                                placeholder="Write a reply to this discussion…"
                                maxLength={2000}
                                autoFocus
                              />
                              <button type="submit" className="notion-btn-sage" disabled={postingComment || !replyBody.trim()}>
                                Reply
                              </button>
                              <button
                                type="button"
                                className="notion-btn-ghost"
                                onClick={() => { setReplyTargetDiscussionId(''); setReplyBody('') }}
                              >
                                Cancel
                              </button>
                            </form>
                          ) : (
                            <button
                              type="button"
                              className="notion-reply-trigger"
                              onClick={() => { setReplyTargetDiscussionId(thread.discussionId); setReplyBody('') }}
                            >
                              <Reply size={12} /> Reply to thread
                            </button>
                          )}
                        </article>
                      ))
                    )}
                  </div>

                  {commentsHasMore && commentsNextCursor && (
                    <button
                      type="button"
                      className="notion-btn-ghost"
                      onClick={() => loadComments(detail.note.commentTargetId || detail.note.id, { append: true, cursor: commentsNextCursor })}
                      disabled={commentsLoading}
                    >
                      {commentsLoading ? 'Loading…' : 'Load more comments'}
                    </button>
                  )}
                </section>
              </>
            )}
          </div>
        </section>
      )}
    </main>
  )
}


