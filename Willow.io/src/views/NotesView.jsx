import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'wouter'
import { FileText, Lock, RefreshCw, Search, Settings } from 'lucide-react'
import { useAuth } from '../AuthContext'
import { studyApi } from '../services/studyApi'
import { GroveIcon } from '../components/GroveLogo'
import './NotesView.css'

function formatSize(bytes) {
  const n = Number(bytes) || 0
  if (n < 1024) return `${n} B`
  if (n < 1024 * 1024) return `${Math.round(n / 1024)} KB`
  return `${(n / (1024 * 1024)).toFixed(1)} MB`
}

function formatDate(value) {
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '—'
  return date.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  })
}

function fileExtensionLabel(doc) {
  const name = doc?.fileName || doc?.name || ''
  const extMatch = name.match(/\.([a-z0-9]+)$/i)
  if (extMatch) return extMatch[1].toUpperCase()
  if (doc?.fileType) return doc.fileType.split('/').pop().toUpperCase()
  return 'DOC'
}

export default function NotesView() {
  const { user } = useAuth()
  const userId = user?.uid || user?.id

  const [documents, setDocuments] = useState([])
  const [selectedId, setSelectedId] = useState('')
  const [query, setQuery] = useState('')
  const [loading, setLoading] = useState(() => Boolean(userId))
  const [error, setError] = useState('')

  useEffect(() => {
    const previousTitle = document.title
    document.title = 'Notes — Willow'
    return () => {
      document.title = previousTitle
    }
  }, [])

  const applyDocuments = useCallback((readOnlyDocs) => {
    setDocuments(readOnlyDocs)
    setSelectedId(prev => {
      if (prev && readOnlyDocs.some(doc => doc.id === prev)) return prev
      return readOnlyDocs[0]?.id || ''
    })
  }, [])

  const loadDocuments = useCallback(async () => {
    if (!userId) {
      setDocuments([])
      setLoading(false)
      return
    }
    setLoading(true)
    setError('')
    try {
      const readOnlyDocs = await studyApi.getReadOnlyDocuments(userId)
      applyDocuments(readOnlyDocs)
    } catch (err) {
      setError(err?.message || 'Unable to load your saved documents.')
    } finally {
      setLoading(false)
    }
  }, [applyDocuments, userId])

  useEffect(() => {
    if (!userId) return undefined
    let active = true
    studyApi.getReadOnlyDocuments(userId)
      .then(readOnlyDocs => {
        if (!active) return
        applyDocuments(readOnlyDocs)
        setError('')
      })
      .catch(err => {
        if (!active) return
        setError(err?.message || 'Unable to load your saved documents.')
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => { active = false }
  }, [applyDocuments, userId])

  const filteredDocuments = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return documents
    return documents.filter(doc =>
      (doc.fileName || '').toLowerCase().includes(q) ||
      (doc.name || '').toLowerCase().includes(q) ||
      (doc.fileType || '').toLowerCase().includes(q)
    )
  }, [documents, query])

  const selectedDoc = useMemo(
    () => filteredDocuments.find(doc => doc.id === selectedId)
      || documents.find(doc => doc.id === selectedId)
      || filteredDocuments[0]
      || null,
    [documents, filteredDocuments, selectedId],
  )

  return (
    <div className="notes-window" role="region" aria-label="Notes — Read-only Documents">
      <header className="notes-window-header">
        <div className="notes-window-brand">
          <GroveIcon size={26} />
          <div>
            <div className="notes-window-title-row">
              <h1>Notes</h1>
              <span className="notes-readonly-badge">
                <Lock size={11} aria-hidden="true" />
                Read-only
              </span>
            </div>
            <p className="notes-window-sub">Your saved documents displayed in read-only mode.</p>
          </div>
        </div>

        <div className="notes-window-actions">
          <button
            type="button"
            className="notes-action-btn"
            onClick={loadDocuments}
            disabled={loading}
            title="Refresh documents"
          >
            <RefreshCw size={14} className={loading ? 'notes-spin' : ''} aria-hidden="true" />
            <span>Refresh</span>
          </button>
          <Link href="/settings/documents" className="notes-action-btn">
            <Settings size={14} aria-hidden="true" />
            <span>Manage documents</span>
          </Link>
        </div>
      </header>

      {error && (
        <div className="notes-error-banner" role="alert">
          {error}
        </div>
      )}

      <div className="notes-window-body">
        <aside className="notes-doc-sidebar" aria-label="Document list">
          <div className="notes-sidebar-top">
            <span>Documents</span>
            <span className="notes-doc-count">{documents.length}</span>
          </div>

          <label className="notes-search-wrap">
            <Search size={14} aria-hidden="true" />
            <input
              type="search"
              value={query}
              onChange={event => setQuery(event.target.value)}
              placeholder="Filter documents…"
              aria-label="Filter documents"
            />
          </label>

          <div className="notes-doc-list">
            {loading ? (
              <p className="notes-empty-msg">Loading your documents…</p>
            ) : filteredDocuments.length === 0 ? (
              <p className="notes-empty-msg">
                {documents.length === 0
                  ? 'No saved documents found yet.'
                  : 'No documents match your filter.'}
              </p>
            ) : (
              filteredDocuments.map(doc => {
                const active = selectedDoc?.id === doc.id
                return (
                  <button
                    key={doc.id}
                    type="button"
                    className={`notes-doc-item${active ? ' is-active' : ''}`}
                    onClick={() => setSelectedId(doc.id)}
                  >
                    <div className="notes-doc-item-icon" aria-hidden="true">
                      <FileText size={16} />
                    </div>
                    <div className="notes-doc-item-text">
                      <strong>{doc.fileName || doc.name || 'Untitled'}</strong>
                      <span>{fileExtensionLabel(doc)} · {formatSize(doc.fileSize)}</span>
                    </div>
                  </button>
                )
              })
            )}
          </div>
        </aside>

        <section className="notes-doc-viewer" aria-label="Read-only document viewer">
          {loading ? (
            <div className="notes-viewer-empty">Loading document details…</div>
          ) : !selectedDoc ? (
            <div className="notes-viewer-empty">
              <FileText size={32} aria-hidden="true" />
              <h2>No documents to display</h2>
              <p>
                Documents you add in Settings appear here automatically in read-only mode.
              </p>
              <Link href="/settings/documents" className="notes-action-btn primary">
                Go to Settings → Documents
              </Link>
            </div>
          ) : (
            <>
              <div className="notes-viewer-head">
                <div>
                  <div className="notes-viewer-badges">
                    <span className="notes-type-badge">{fileExtensionLabel(selectedDoc)}</span>
                    <span className="notes-readonly-inline">
                      <Lock size={11} aria-hidden="true" /> Read-only view
                    </span>
                  </div>
                  <h2>{selectedDoc.name || selectedDoc.fileName || 'Untitled document'}</h2>
                  <p className="notes-viewer-filename">{selectedDoc.fileName || selectedDoc.name}</p>
                </div>
              </div>

              <dl className="notes-meta-grid">
                <div>
                  <dt>File name</dt>
                  <dd>{selectedDoc.fileName || selectedDoc.name || '—'}</dd>
                </div>
                <div>
                  <dt>Format</dt>
                  <dd>{selectedDoc.fileType || fileExtensionLabel(selectedDoc)}</dd>
                </div>
                <div>
                  <dt>Size</dt>
                  <dd>{formatSize(selectedDoc.fileSize)}</dd>
                </div>
                <div>
                  <dt>Saved</dt>
                  <dd>{formatDate(selectedDoc.createdAt)}</dd>
                </div>
              </dl>

              <div className="notes-content-surface">
                {selectedDoc.textPreview ? (
                  <pre className="notes-text-preview">{selectedDoc.textPreview}</pre>
                ) : (
                  <div className="notes-binary-notice">
                    <FileText size={24} aria-hidden="true" />
                    <p>
                      <strong>{selectedDoc.fileName || selectedDoc.name}</strong> is saved as a read-only{' '}
                      {fileExtensionLabel(selectedDoc)} file ({formatSize(selectedDoc.fileSize)}).
                    </p>
                    <span>
                      Plain-text documents display their contents directly here. Editing and deletion are disabled in Notes.
                    </span>
                  </div>
                )}
              </div>
            </>
          )}
        </section>
      </div>
    </div>
  )
}
