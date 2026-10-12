import { useState, useEffect, useRef } from 'react'
import { useAuth } from '../AuthContext'
import { studyApi } from '../services/studyApi'
import { Search, Plus, Tag, Trash2, Clock, Hash } from 'lucide-react'

export default function NotesView() {
  const { user } = useAuth()
  const userId = user?.id
  const [notes, setNotes] = useState([])
  const [activeId, setActiveId] = useState(null)
  const [search, setSearch] = useState('')
  const [activeTag, setActiveTag] = useState(null)
  const [body, setBody] = useState('')
  const [saveState, setSaveState] = useState('saved') // 'saved' | 'saving' | 'unsaved'
  const saveTimer = useRef(null)
  const isNew = useRef(false)

  // Load notes from the backend
  useEffect(() => {
    if (!userId) return
    let active = true
    studyApi.getNotes().then(list => {
      if (!active) return
      setNotes(list)
      setActiveId(prev => prev ?? (list[0]?.id || null))
    }).catch(() => { if (active) setSaveState('unsaved') })
    return () => { active = false }
  }, [userId])

  // Sync body when active note changes
  useEffect(() => {
    const note = notes.find(n => n.id === activeId)
    if (note && !isNew.current) {
      setBody(note.body || '')
    }
    isNew.current = false
  }, [activeId, notes])

  // Autosave
  useEffect(() => {
    if (!activeId) return
    setSaveState('unsaved')
    clearTimeout(saveTimer.current)
    saveTimer.current = setTimeout(async () => {
      setSaveState('saving')
      try {
        const title = body.split('\n')[0].slice(0, 80) || 'Untitled'
        const updated = await studyApi.updateNote(activeId, {
          body, title, excerpt: body.slice(0, 120).replace(/\n/g, ' '),
        })
        setNotes(prev => prev.map(note => note.id === updated.id ? updated : note))
        setSaveState('saved')
      } catch {
        setSaveState('unsaved')
      }
    }, 800)
    return () => clearTimeout(saveTimer.current)
  }, [body, activeId])

  async function newNote() {
    isNew.current = true
    const note = await studyApi.createNote({
      body: '',
      title: 'Untitled',
      tags: [],
      excerpt: '',
    })
    setNotes(prev => [note, ...prev])
    setActiveId(note.id)
    setBody('')
    setSaveState('saved')
  }

  async function deleteNote(id) {
    await studyApi.deleteNote(id)
    setNotes(prev => prev.filter(note => note.id !== id))
    if (activeId === id) {
      const remaining = notes.filter(n => n.id !== id)
      setActiveId(remaining[0]?.id || null)
    }
  }

  // Derive title from first line
  function handleBodyChange(val) { setBody(val) }

  // Collect all tags
  const allTags = [...new Set(notes.flatMap(n => n.tags || []))]

  // Filter
  const filtered = notes.filter(n => {
    const text = (n.title + n.body).toLowerCase()
    const matchSearch = !search || text.includes(search.toLowerCase())
    const matchTag = !activeTag || (n.tags || []).includes(activeTag)
    return matchSearch && matchTag
  })

  const activeNote = notes.find(n => n.id === activeId)

  return (
    <div className="view notes-view">
     
      {/* Editor */}
      <div className="notes-editor">
        {activeNote ? (
          <>
            <div className="editor-toolbar">
              <div className="editor-meta">
                <Clock size={13} />
                <span>{formatRelative(activeNote.updatedAt)}</span>
                <span className={`save-dot ${saveState}`} />
                <span className="save-label">{saveState === 'saving' ? 'Saving…' : saveState === 'unsaved' ? 'Unsaved' : 'Saved'}</span>
              </div>
              <div className="editor-actions">
                <button
                  className="btn-icon btn-danger"
                  onClick={() => deleteNote(activeId)}
                  aria-label="Delete note"
                >
                  <Trash2 size={15} />
                </button>
              </div>
            </div>
            <textarea
              id="notes-editor"
              className="editor-area"
              value={body}
              onChange={e => handleBodyChange(e.target.value)}
              placeholder="Start writing… The first line becomes the title."
              spellCheck
              autoFocus
            />
            <div className="editor-footer">
              <Tag size={13} />
              <TagEditor
                tags={activeNote.tags || []}
                onChange={async tags => {
                  const updated = await studyApi.updateNote(activeId, { tags })
                  setNotes(prev => prev.map(note => note.id === updated.id ? updated : note))
                }}
              />
            </div>
          </>
        ) : (
          <div className="notes-placeholder">
            <Plus size={32} strokeWidth={1.5} />
            <p>Create your first note</p>
            <button className="btn-primary" onClick={newNote}>New note</button>
          </div>
        )}
      </div>
    </div>
  )
}

function TagEditor({ tags, onChange }) {
  const [input, setInput] = useState('')
  function add(e) {
    if (e.key === 'Enter' && input.trim()) {
      const t = input.trim().toLowerCase().replace(/\s+/g, '-')
      if (!tags.includes(t)) onChange([...tags, t])
      setInput('')
    }
  }
  function remove(t) { onChange(tags.filter(x => x !== t)) }
  return (
    <div className="tag-editor">
      {tags.map(t => (
        <span key={t} className="note-tag editable">
          <Hash size={10} />{t}
          <button onClick={() => remove(t)} aria-label={`Remove tag ${t}`}>×</button>
        </span>
      ))}
      <input
        value={input}
        onChange={e => setInput(e.target.value)}
        onKeyDown={add}
        placeholder="Add tag…"
        className="tag-input"
        aria-label="Add tag, press Enter to confirm"
      />
    </div>
  )
}

function formatRelative(ts) {
  if (!ts) return ''
  const d = ts.toDate ? ts.toDate() : new Date(ts)
  const diff = (Date.now() - d.getTime()) / 1000
  if (diff < 60) return 'just now'
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`
  if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
}
