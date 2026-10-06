import { useState, useEffect, useRef } from 'react'
import { db } from '../Auth/firebase'
import { useAuth } from '../AuthContext'
import {
  collection, addDoc, updateDoc, deleteDoc,
  doc, serverTimestamp, query, orderBy, onSnapshot
} from 'firebase/firestore'
import { Search, Plus, Tag, Trash2, Clock, Hash } from 'lucide-react'

export default function NotesView() {
  const { user } = useAuth()
  const [notes, setNotes] = useState([])
  const [activeId, setActiveId] = useState(null)
  const [search, setSearch] = useState('')
  const [activeTag, setActiveTag] = useState(null)
  const [body, setBody] = useState('')
  const [saveState, setSaveState] = useState('saved') // 'saved' | 'saving' | 'unsaved'
  const saveTimer = useRef(null)
  const isNew = useRef(false)

  // Realtime notes
  useEffect(() => {
    if (!user) return
    const q = query(collection(db, 'users', user.uid, 'notes'), orderBy('updatedAt', 'desc'))
    const unsub = onSnapshot(q, snap => {
      const list = snap.docs.map(d => ({ id: d.id, ...d.data() }))
      setNotes(list)
      // select first if nothing active
      setActiveId(prev => prev ?? (list[0]?.id || null))
    })
    return unsub
  }, [user])

  // Sync body when active note changes
  useEffect(() => {
    const note = notes.find(n => n.id === activeId)
    if (note && !isNew.current) {
      setBody(note.body || '')
    }
    isNew.current = false
  }, [activeId])

  // Autosave
  useEffect(() => {
    if (!activeId) return
    setSaveState('unsaved')
    clearTimeout(saveTimer.current)
    saveTimer.current = setTimeout(async () => {
      setSaveState('saving')
      try {
        await updateDoc(doc(db, 'users', user.uid, 'notes', activeId), {
          body,
          updatedAt: serverTimestamp(),
          excerpt: body.slice(0, 120).replace(/\n/g, ' '),
        })
        setSaveState('saved')
      } catch {
        setSaveState('unsaved')
      }
    }, 800)
    return () => clearTimeout(saveTimer.current)
  }, [body])

  async function newNote() {
    isNew.current = true
    const ref = await addDoc(collection(db, 'users', user.uid, 'notes'), {
      body: '',
      title: 'Untitled',
      tags: [],
      excerpt: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    })
    setActiveId(ref.id)
    setBody('')
    setSaveState('saved')
  }

  async function deleteNote(id) {
    await deleteDoc(doc(db, 'users', user.uid, 'notes', id))
    if (activeId === id) {
      const remaining = notes.filter(n => n.id !== id)
      setActiveId(remaining[0]?.id || null)
    }
  }

  // Derive title from first line
  async function handleBodyChange(val) {
    setBody(val)
    const firstLine = val.split('\n')[0].slice(0, 80) || 'Untitled'
    if (activeId) {
      clearTimeout(saveTimer.current)
      saveTimer.current = setTimeout(async () => {
        setSaveState('saving')
        try {
          await updateDoc(doc(db, 'users', user.uid, 'notes', activeId), {
            body: val,
            title: firstLine,
            excerpt: val.slice(0, 120).replace(/\n/g, ' '),
            updatedAt: serverTimestamp(),
          })
          setSaveState('saved')
        } catch {
          setSaveState('unsaved')
        }
      }, 800)
    }
  }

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
      {/* Sidebar */}
      <aside className="notes-sidebar">
        <div className="notes-sidebar-top">
          <div className="search-bar">
            <Search size={14} />
            <input
              id="notes-search"
              type="search"
              placeholder="Search notes…"
              value={search}
              onChange={e => setSearch(e.target.value)}
              aria-label="Search notes"
            />
          </div>
          <button className="btn-icon" id="new-note-btn" onClick={newNote} aria-label="New note">
            <Plus size={18} />
          </button>
        </div>

        {allTags.length > 0 && (
          <div className="tag-filter">
            <button
              className={`tag-chip ${!activeTag ? 'active' : ''}`}
              onClick={() => setActiveTag(null)}
            >All</button>
            {allTags.map(t => (
              <button
                key={t}
                className={`tag-chip ${activeTag === t ? 'active' : ''}`}
                onClick={() => setActiveTag(t === activeTag ? null : t)}
              ><Hash size={11} />{t}</button>
            ))}
          </div>
        )}

        <ul className="notes-list" role="listbox" aria-label="Notes">
          {filtered.map(n => (
            <li
              key={n.id}
              role="option"
              aria-selected={n.id === activeId}
              className={`note-item ${n.id === activeId ? 'active' : ''}`}
              onClick={() => setActiveId(n.id)}
            >
              <div className="note-item-title">{n.title || 'Untitled'}</div>
              <div className="note-item-meta">
                <Clock size={11} />
                <span>{formatRelative(n.updatedAt)}</span>
                {(n.tags || []).map(t => <span key={t} className="note-tag"><Hash size={9} />{t}</span>)}
              </div>
              <div className="note-item-excerpt">{n.excerpt || ''}</div>
            </li>
          ))}
          {filtered.length === 0 && (
            <li className="notes-empty">
              {search ? 'No notes match.' : 'No notes yet.'}
            </li>
          )}
        </ul>
      </aside>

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
                  await updateDoc(doc(db, 'users', user.uid, 'notes', activeId), { tags })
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
