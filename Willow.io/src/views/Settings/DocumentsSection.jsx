import { useEffect, useRef, useState } from 'react'
import { FileText, Upload, Trash2 } from 'lucide-react'
import { useAuth } from '../../AuthContext'
import { studyApi } from '../../services/studyApi'

const ACCEPT = '.pdf,.doc,.docx,.ppt,.pptx,.txt,.png,.jpg,.jpeg'
const MAX_BYTES = 25 * 1024 * 1024

function formatSize(bytes) {
  const n = Number(bytes) || 0
  if (n < 1024) return `${n} B`
  if (n < 1024 * 1024) return `${Math.round(n / 1024)} KB`
  return `${(n / (1024 * 1024)).toFixed(1)} MB`
}

export default function DocumentsSection() {
  const { user } = useAuth()
  const userId = user?.uid || user?.id
  const inputRef = useRef(null)

  const [docs, setDocs] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!userId) { setLoading(false); return undefined }
    let active = true
    studyApi.getDocuments(userId).then(list => {
      if (!active) return
      setDocs(list || [])
      setLoading(false)
    })
    return () => { active = false }
  }, [userId])

  async function pickFile(event) {
    const file = event.target.files?.[0] || null
    event.target.value = ''
    if (!file) return
    setError('')
    if (file.size > MAX_BYTES) return setError('Files must be 25 MB or smaller.')
    if (!userId) return setError('Your session has expired. Please sign in again.')
    try {
      let textPreview = null
      const isTextFile = file.type?.startsWith('text/') || /\.(txt|md|csv)$/i.test(file.name)
      if (isTextFile && file.size <= 64 * 1024 && typeof file.text === 'function') {
        textPreview = await file.text().catch(() => null)
      }
      const saved = await studyApi.addDocument(userId, {
        name: file.name.replace(/\.[^.]+$/, ''),
        fileName: file.name,
        fileType: file.type || '',
        fileSize: file.size,
        textPreview,
      })
      setDocs(prev => [saved, ...prev])
    } catch (requestError) {
      setError(requestError?.message || 'Could not add that document. Please try again.')
    }
  }

  async function remove(id) {
    await studyApi.deleteDocument(userId, id)
    setDocs(prev => prev.filter(doc => doc.id !== id))
  }

  return (
    <section className="settings-section-panel">
      <div className="grove-ui gu-stack">
        <header className="gu-stack" style={{ gap: 4 }}>
          <p className="gu-eyebrow">DOCUMENTS</p>
          <h2 className="gu-section-title">Your documents</h2>
          <p className="gu-subtitle">Upload slides, timetables or notes to keep them together.</p>
        </header>

        <div className="gu-file">
          <input
            ref={inputRef}
            type="file"
            accept={ACCEPT}
            className="gu-visually-hidden"
            onChange={pickFile}
            aria-label="Upload a document"
          />
          <button type="button" className="gu-file-drop" onClick={() => inputRef.current?.click()}>
            <Upload size={18} aria-hidden="true" /> Upload a document (PDF, Word, PowerPoint, images)
          </button>
          <p className="gu-hint">Up to 25 MB per file.</p>
          {error && <p className="gu-error" role="alert">{error}</p>}
        </div>

        <hr className="gu-divider" />

        <div>
          <h3 className="gu-hand" style={{ fontSize: '1.3rem', marginBottom: 6 }}>Saved</h3>
          {loading ? (
            <p className="gu-empty">Loading…</p>
          ) : docs.length === 0 ? (
            <p className="gu-empty">No documents yet. Upload one above.</p>
          ) : (
            docs.map(doc => (
              <div className="gu-tracker-entry" key={doc.id}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                  <FileText size={18} aria-hidden="true" style={{ flexShrink: 0 }} />
                  <div style={{ minWidth: 0 }}>
                    <div style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{doc.fileName || doc.name}</div>
                    <div className="gu-entry-meta">{formatSize(doc.fileSize)}</div>
                  </div>
                </div>
                <button
                  type="button"
                  className="gu-link"
                  onClick={() => remove(doc.id)}
                  aria-label={`Delete ${doc.fileName || doc.name}`}
                >
                  <Trash2 size={16} aria-hidden="true" />
                </button>
              </div>
            ))
          )}
        </div>
      </div>
    </section>
  )
}
