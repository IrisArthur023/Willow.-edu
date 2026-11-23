import { useState, useEffect, useCallback, useRef } from 'react'
import {
  Share2,
  X,
  Bold,
  Italic,
  Underline,
  Strikethrough,
  AlignLeft,
  AlignCenter,
  AlignRight,
  Link2,
  Quote,
  List,
  ListOrdered,
  Heading2,
  RemoveFormatting,
  Star,
  Trash2,
  Sun,
  Moon,
  BookOpen,
  Plus,
  Check,
  RefreshCw,
} from 'lucide-react'
import { useAuth } from '../AuthContext'
import './JournalView.css'

// ── Helpers ──
const pad = (v) => String(v).padStart(2, '0')
const toDayKey = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`

const MOODS = ['😔', '😐', '🙂', '😊', '🤩']
const MOOD_LABELS = ['Struggling', 'Okay', 'Good', 'Great', 'Amazing']

const PROMPTS = [
  'What is your main intention for your studies today?',
  'What are three things you are grateful for right now?',
  'What is one challenge you faced yesterday and what did you learn?',
  'What does success look like for you today?',
  'What is draining your energy lately, and what can you do about it?',
  'Describe one thing you are proud of this week.',
  'What would make today feel complete?',
  'Write freely — anything on your mind.',
]

const LS_KEY = (uid) => `willow_journal_${uid}`

function loadEntries(uid) {
  try {
    const raw = localStorage.getItem(LS_KEY(uid))
    return raw ? JSON.parse(raw) : []
  } catch {
    return []
  }
}

function saveEntries(uid, entries) {
  try {
    localStorage.setItem(LS_KEY(uid), JSON.stringify(entries))
  } catch {
    // Storage unavailable (private mode/quota) — entries stay in memory for the session.
  }
}

// ── Rich text helpers ──
const ALLOWED_TAGS = new Set(['P', 'DIV', 'BR', 'B', 'STRONG', 'I', 'EM', 'U', 'S', 'DEL', 'STRIKE', 'UL', 'OL', 'LI', 'BLOCKQUOTE', 'A', 'H2'])
const HTML_BODY = /<(p|div|br|b|strong|i|em|u|s|del|strike|ul|ol|li|blockquote|a|h2)\b[^>]*>/i

function escapeHtml(value = '') {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
}

function bodyToHtml(body = '') {
  if (!body) return ''
  if (HTML_BODY.test(body)) return sanitizeHtml(body)
  return body
    .split(/\n{2,}/)
    .map((para) => `<p>${escapeHtml(para).replace(/\n/g, '<br>')}</p>`)
    .join('')
}

function sanitizeHtml(html = '') {
  const doc = new DOMParser().parseFromString(html, 'text/html')
  const root = doc.body

  root.querySelectorAll('script, style, iframe, object, embed, link, meta, form, input, img, svg, math').forEach((n) => n.remove())

  let changed = true
  while (changed) {
    changed = false
    root.querySelectorAll('*').forEach((el) => {
      if (!ALLOWED_TAGS.has(el.tagName)) {
        el.replaceWith(...el.childNodes)
        changed = true
      }
    })
  }

  root.querySelectorAll('*').forEach((el) => {
    const href = el.tagName === 'A' ? el.getAttribute('href') : null
    const align = el.getAttribute('align') || el.style?.textAlign || ''
    ;[...el.attributes].forEach((attr) => el.removeAttribute(attr.name))
    if (href && /^(https?:|mailto:)/i.test(href)) {
      el.setAttribute('href', href)
      el.setAttribute('target', '_blank')
      el.setAttribute('rel', 'noopener noreferrer')
    }
    if (['left', 'center', 'right', 'justify'].includes(align)) {
      el.style.textAlign = align
    }
  })

  return root.innerHTML
}

function htmlToText(html = '') {
  if (!html) return ''
  if (!HTML_BODY.test(html)) return html
  const doc = new DOMParser().parseFromString(html, 'text/html')
  return (doc.body.textContent || '').replace(/\s+/g, ' ').trim()
}

export default function JournalView() {
  const { user } = useAuth()
  const uid = user?.uid || user?.id || 'guest'

  const [entryStore, setEntryStore] = useState(() => ({ uid, entries: loadEntries(uid) }))
  let entries = entryStore.entries
  if (entryStore.uid !== uid) {
    entries = loadEntries(uid)
    setEntryStore({ uid, entries })
  }

  const setEntries = useCallback((updater) => {
    setEntryStore((prev) => {
      const next = typeof updater === 'function' ? updater(prev.entries) : updater
      saveEntries(prev.uid, next)
      return { uid: prev.uid, entries: next }
    })
  }, [])

  const [activeEntry, setActiveEntry] = useState(null) // entry being edited/viewed
  const [isWriting, setIsWriting] = useState(false)

  // Compose state
  const [draftTitle, setDraftTitle] = useState('')
  const [draftBody, setDraftBody] = useState('')
  const [draftMood, setDraftMood] = useState(2)
  const [draftPrompt, setDraftPrompt] = useState('')
  const [draftStarred, setDraftStarred] = useState(false)
  const [draftSession, setDraftSession] = useState('morning') // morning | evening
  const [shareNote, setShareNote] = useState('')

  const editorRef = useRef(null)
  const [initialHtml, setInitialHtml] = useState('')

  // ── Active format state (updates on selection change / keyup) ──
  const [activeFormats, setActiveFormats] = useState({
    bold: false,
    italic: false,
    underline: false,
    strikeThrough: false,
    justifyLeft: false,
    justifyCenter: false,
    justifyRight: false,
    insertUnorderedList: false,
    insertOrderedList: false,
    heading: false,
    blockquote: false,
  })

  const updateActiveFormats = useCallback(() => {
    const sel = window.getSelection()
    if (!sel || sel.rangeCount === 0) return
    // Check if selection is inside the editor
    const editorEl = editorRef.current
    if (!editorEl || !editorEl.contains(sel.anchorNode)) return

    const isHeading = (() => {
      let node = sel.anchorNode
      while (node && node !== editorEl) {
        if (node.nodeName && /^H[1-6]$/.test(node.nodeName)) return true
        node = node.parentNode
      }
      return false
    })()

    const isBlockquote = (() => {
      let node = sel.anchorNode
      while (node && node !== editorEl) {
        if (node.nodeName === 'BLOCKQUOTE') return true
        node = node.parentNode
      }
      return false
    })()

    setActiveFormats({
      bold: document.queryCommandState('bold'),
      italic: document.queryCommandState('italic'),
      underline: document.queryCommandState('underline'),
      strikeThrough: document.queryCommandState('strikeThrough'),
      justifyLeft: document.queryCommandState('justifyLeft'),
      justifyCenter: document.queryCommandState('justifyCenter'),
      justifyRight: document.queryCommandState('justifyRight'),
      insertUnorderedList: document.queryCommandState('insertUnorderedList'),
      insertOrderedList: document.queryCommandState('insertOrderedList'),
      heading: isHeading,
      blockquote: isBlockquote,
    })
  }, [])

  const [filter, setFilter] = useState('all') // all | starred | morning | evening

  const [currentTime, setCurrentTime] = useState(new Date())

  // Clock tick
  useEffect(() => {
    const t = setInterval(() => setCurrentTime(new Date()), 60000)
    return () => clearInterval(t)
  }, [])

  const todayKey = toDayKey(new Date())
  const todayEntry = entries.find((e) => e.date === todayKey && e.session === 'morning')
  const eveningEntry = entries.find((e) => e.date === todayKey && e.session === 'evening')

  const hour = currentTime.getHours()
  const greeting =
    hour < 12 ? 'Good Morning' : hour < 17 ? 'Good Afternoon' : 'Good Evening'

  // Pick a random prompt
  const randomPrompt = useCallback(() => {
    setDraftPrompt(PROMPTS[Math.floor(Math.random() * PROMPTS.length)])
  }, [])

  function openNew(session = 'morning') {
    const today = new Date()
    const prompt = PROMPTS[Math.floor(Math.random() * PROMPTS.length)]
    setDraftTitle(
      `${today.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })} — ${session === 'morning' ? '🌅 Morning' : '🌙 Evening'}`
    )
    setDraftBody('')
    setInitialHtml('')
    setDraftMood(2)
    setDraftStarred(false)
    setDraftSession(session)
    setDraftPrompt(prompt)
    setShareNote('')
    setActiveEntry(null)
    setIsWriting(true)
  }

  function openEdit(entry) {
    setDraftTitle(entry.title)
    setDraftBody(entry.body)
    setInitialHtml(bodyToHtml(entry.body))
    setDraftMood(entry.mood ?? 2)
    setDraftStarred(entry.starred ?? false)
    setDraftSession(entry.session ?? 'morning')
    setDraftPrompt(entry.prompt ?? '')
    setShareNote('')
    setActiveEntry(entry)
    setIsWriting(true)
  }

  function closeCompose() {
    setIsWriting(false)
    setActiveEntry(null)
  }

  function saveEntry() {
    const html = sanitizeHtml(editorRef.current?.innerHTML || '')
    const text = htmlToText(html)

    if (!text && !draftTitle.trim()) {
      closeCompose()
      return
    }

    const now = new Date()
    const entry = {
      id: activeEntry?.id ?? `j_${Date.now()}`,
      title: draftTitle.trim() || `Entry — ${toDayKey(now)}`,
      body: html,
      mood: draftMood,
      starred: draftStarred,
      session: draftSession,
      prompt: draftPrompt,
      date: toDayKey(now),
      createdAt: activeEntry?.createdAt ?? now.toISOString(),
      updatedAt: now.toISOString(),
    }

    setEntries((prev) => {
      const next = activeEntry
        ? prev.map((e) => (e.id === activeEntry.id ? entry : e))
        : [entry, ...prev]
      saveEntries(uid, next)
      return next
    })

    setIsWriting(false)
    setActiveEntry(null)
  }

  function deleteEntry(id) {
    setEntries((prev) => {
      const next = prev.filter((e) => e.id !== id)
      saveEntries(uid, next)
      return next
    })
    if (activeEntry?.id === id) {
      setIsWriting(false)
      setActiveEntry(null)
    }
  }

  // ── Editor commands ──
  function exec(command, value = null) {
    editorRef.current?.focus()
    document.execCommand(command, false, value)
    setDraftBody(editorRef.current?.innerHTML || '')
    // Slight delay so browser updates queryCommandState before we read it
    setTimeout(updateActiveFormats, 0)
  }

  function handleLink() {
    const sel = window.getSelection()
    const selectedText = sel && sel.rangeCount > 0 ? sel.toString() : ''
    // If selection is already a link, unlink it
    if (document.queryCommandState('unlink') || document.queryCommandEnabled('unlink')) {
      const anchor = sel?.anchorNode?.parentElement?.closest('a')
      if (anchor) {
        exec('unlink')
        return
      }
    }
    const url = window.prompt('Enter link URL:', 'https://')
    if (!url || url === 'https://') return
    const href = /^(https?:|mailto:)/i.test(url) ? url : `https://${url}`
    exec('createLink', href)
  }

  function handleHeading() {
    editorRef.current?.focus()
    const sel = window.getSelection()
    if (!sel || sel.rangeCount === 0) return

    // Check if we're already inside a heading — if so, convert back to paragraph
    let node = sel.anchorNode
    const editorEl = editorRef.current
    let inHeading = false
    while (node && node !== editorEl) {
      if (node.nodeName && /^H[1-6]$/.test(node.nodeName)) {
        inHeading = true
        break
      }
      node = node.parentNode
    }
    document.execCommand('formatBlock', false, inHeading ? 'p' : 'h2')
    setDraftBody(editorRef.current?.innerHTML || '')
    setTimeout(updateActiveFormats, 0)
  }

  function handleBlockquote() {
    editorRef.current?.focus()
    const sel = window.getSelection()
    if (!sel || sel.rangeCount === 0) return

    // Check if already inside a blockquote — if so, convert back to paragraph
    let node = sel.anchorNode
    const editorEl = editorRef.current
    let inBq = false
    while (node && node !== editorEl) {
      if (node.nodeName === 'BLOCKQUOTE') {
        inBq = true
        break
      }
      node = node.parentNode
    }
    document.execCommand('formatBlock', false, inBq ? 'p' : 'blockquote')
    setDraftBody(editorRef.current?.innerHTML || '')
    setTimeout(updateActiveFormats, 0)
  }

  function handleClearFormatting() {
    editorRef.current?.focus()
    document.execCommand('removeFormat', false, null)
    // Also reset block-level formatting to paragraph
    document.execCommand('formatBlock', false, 'p')
    setDraftBody(editorRef.current?.innerHTML || '')
    setTimeout(updateActiveFormats, 0)
  }

  const keepSelection = (e) => e.preventDefault()

  async function handleShare() {
    const text = [draftTitle.trim(), htmlToText(editorRef.current?.innerHTML || '')]
      .filter(Boolean)
      .join('\n\n')
    if (!text) return
    try {
      if (navigator.share) {
        await navigator.share({ title: draftTitle.trim() || 'Journal note', text })
        setShareNote('Shared')
      } else {
        await navigator.clipboard.writeText(text)
        setShareNote('Copied to clipboard')
      }
    } catch {
      setShareNote('Could not share')
    }
    setTimeout(() => setShareNote(''), 2200)
  }

  function handleEditorInput() {
    setDraftBody(editorRef.current?.innerHTML || '')
    updateActiveFormats()
  }

  // Sync editor innerHTML when opening a new/existing entry (avoids dangerouslySetInnerHTML
  // fighting with contentEditable on subsequent keystrokes).
  useEffect(() => {
    const el = editorRef.current
    if (!el) return
    el.innerHTML = initialHtml
    // Move caret to end
    const range = document.createRange()
    const sel = window.getSelection()
    range.selectNodeContents(el)
    range.collapse(false)
    sel?.removeAllRanges()
    sel?.addRange(range)
  }, [initialHtml])

  // Filtered list for sidebar
  const filteredEntries = entries.filter((e) => {
    if (filter === 'starred') return e.starred
    if (filter === 'morning') return e.session === 'morning'
    if (filter === 'evening') return e.session === 'evening'
    return true
  })

  const formattedDate = currentTime.toLocaleDateString(undefined, {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  })

  const wordCount = htmlToText(draftBody).split(/\s+/).filter(Boolean).length

  return (
    <div className="journal-workspace" role="main" aria-label="Daily Journal">
      <div className="journal-ambient" aria-hidden="true">
        <span className="journal-blob journal-blob--warm" />
        <span className="journal-blob journal-blob--cool" />
        <span className="journal-blob journal-blob--green" />
      </div>

      {/* ── Left Panel: Entry List ── */}
      <aside className="journal-sidebar">
        <div className="journal-sidebar-header">
          <div className="journal-sidebar-title">
            <BookOpen size={15} />
            <span>Journal</span>
          </div>
          <button
            className="journal-new-btn"
            onClick={() => openNew('morning')}
            title="New entry"
            aria-label="New journal entry"
          >
            <Plus size={14} />
          </button>
        </div>

        {/* Filter tabs */}
        <div className="journal-filter-tabs">
          {['all', 'starred', 'morning', 'evening'].map((f) => (
            <button
              key={f}
              className={`journal-filter-tab ${filter === f ? 'active' : ''}`}
              onClick={() => setFilter(f)}
            >
              {f === 'all' && 'All'}
              {f === 'starred' && '★ Starred'}
              {f === 'morning' && 'Morning'}
              {f === 'evening' && 'Evening'}
            </button>
          ))}
        </div>

        {/* Entry list */}
        <div className="journal-entry-list">
          {filteredEntries.length === 0 ? (
            <div className="journal-empty-list">No entries yet.</div>
          ) : (
            filteredEntries.map((e) => (
              <button
                key={e.id}
                className={`journal-entry-card ${activeEntry?.id === e.id ? 'active' : ''}`}
                onClick={() => openEdit(e)}
              >
                <div className="journal-entry-card-top">
                  <span className="journal-entry-card-date">
                    {e.session === 'morning' ? '🌅' : '🌙'} {e.date}
                  </span>
                  <div className="journal-entry-card-marks">
                    {e.starred && <Star size={11} className="journal-entry-star" fill="currentColor" />}
                    <span className="journal-mood-badge">{MOODS[e.mood ?? 2]}</span>
                  </div>
                </div>
                <div className="journal-entry-card-title">{e.title}</div>
                <div className="journal-entry-card-preview">
                  {htmlToText(e.body).slice(0, 72)}
                  {htmlToText(e.body).length > 72 ? '…' : ''}
                </div>
              </button>
            ))
          )}
        </div>
      </aside>

      {/* ── Main Panel ── */}
      <main className="journal-main">
        {!isWriting ? (
          /* ── Today's overview / landing state ── */
          <div className="journal-landing">
            <div className="journal-landing-date">{formattedDate}</div>
            <h1 className="journal-landing-greeting">
              {greeting}, {user?.displayName || user?.username || 'Scholar'}.
            </h1>
            <p className="journal-landing-sub">
              Reflection is the compass that keeps you on course. Take a moment
              to capture your thoughts.
            </p>

            {/* Quick-start cards */}
            <div className="journal-quick-cards">
              <button
                className={`journal-quick-card ${todayEntry ? 'done' : ''}`}
                onClick={() => (todayEntry ? openEdit(todayEntry) : openNew('morning'))}
              >
                <div className="journal-quick-card-icon">
                  <Sun size={20} />
                </div>
                <div>
                  <div className="journal-quick-card-label">Morning Entry</div>
                  <div className="journal-quick-card-sub">
                    {todayEntry ? 'Written ✓ — tap to edit' : 'Set intentions for your day'}
                  </div>
                </div>
                {todayEntry && (
                  <span className="journal-done-badge">
                    <Check size={12} />
                  </span>
                )}
              </button>

              <button
                className={`journal-quick-card ${eveningEntry ? 'done' : ''}`}
                onClick={() => (eveningEntry ? openEdit(eveningEntry) : openNew('evening'))}
              >
                <div className="journal-quick-card-icon">
                  <Moon size={20} />
                </div>
                <div>
                  <div className="journal-quick-card-label">Evening Reflection</div>
                  <div className="journal-quick-card-sub">
                    {eveningEntry ? 'Written ✓ — tap to edit' : 'Review and wind down'}
                  </div>
                </div>
                {eveningEntry && (
                  <span className="journal-done-badge">
                    <Check size={12} />
                  </span>
                )}
              </button>
            </div>

            {/* Stats row */}
            <div className="journal-stats-row">
              <div className="journal-stat">
                <span className="journal-stat-num">{entries.length}</span>
                <span className="journal-stat-label">Total Entries</span>
              </div>
              <div className="journal-stat">
                <span className="journal-stat-num">
                  {entries.filter((e) => e.starred).length}
                </span>
                <span className="journal-stat-label">Starred</span>
              </div>
              <div className="journal-stat">
                <span className="journal-stat-num">
                  {new Set(entries.map((e) => e.date)).size}
                </span>
                <span className="journal-stat-label">Days Logged</span>
              </div>
              <div className="journal-stat">
                <span className="journal-stat-num">
                  {entries.length > 0
                    ? MOODS[Math.round(entries.reduce((s, e) => s + (e.mood ?? 2), 0) / entries.length)]
                    : '—'}
                </span>
                <span className="journal-stat-label">Avg Mood</span>
              </div>
            </div>

            {/* Recent entries preview */}
            {entries.length > 0 && (
              <div className="journal-recent-section">
                <div className="journal-recent-header">Recent Entries</div>
                {entries.slice(0, 3).map((e) => (
                  <button
                    key={e.id}
                    className="journal-recent-row"
                    onClick={() => openEdit(e)}
                  >
                    <span className="journal-recent-date">
                      {e.session === 'morning' ? '🌅' : '🌙'} {e.date}
                    </span>
                    <span className="journal-recent-title">{e.title}</span>
                    <span className="journal-recent-mood">{MOODS[e.mood ?? 2]}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        ) : (
          /* ── Notes editor ── */
          <div className="notes-sheet" key={activeEntry?.id ?? 'new'}>
            <header className="notes-header">
              <span className="notes-brand">Notes</span>
              <div className="notes-header-actions">
                <button
                  type="button"
                  className="notes-icon-btn"
                  onClick={handleShare}
                  title="Share note"
                  aria-label="Share note"
                >
                  <Share2 size={15} />
                </button>
                <button type="button" className="notes-pill notes-pill--ghost" onClick={closeCompose}>
                  Discard
                </button>
                <button type="button" className="notes-pill notes-pill--primary" onClick={saveEntry}>
                  Save &amp; Close
                </button>
                <button
                  type="button"
                  className="notes-icon-btn notes-icon-btn--close"
                  onClick={closeCompose}
                  aria-label="Close note"
                  title="Close"
                >
                  <X size={16} />
                </button>
              </div>
            </header>

            <div className="notes-toolbar" role="toolbar" aria-label="Text formatting">
              <button
                type="button"
                onMouseDown={keepSelection}
                onClick={() => exec('bold')}
                title="Bold (Ctrl+B)"
                aria-label="Bold"
                aria-pressed={activeFormats.bold}
                className={activeFormats.bold ? 'active' : ''}
              >
                <Bold size={15} />
              </button>
              <button
                type="button"
                onMouseDown={keepSelection}
                onClick={() => exec('italic')}
                title="Italic (Ctrl+I)"
                aria-label="Italic"
                aria-pressed={activeFormats.italic}
                className={activeFormats.italic ? 'active' : ''}
              >
                <Italic size={15} />
              </button>
              <button
                type="button"
                onMouseDown={keepSelection}
                onClick={() => exec('underline')}
                title="Underline (Ctrl+U)"
                aria-label="Underline"
                aria-pressed={activeFormats.underline}
                className={activeFormats.underline ? 'active' : ''}
              >
                <Underline size={15} />
              </button>
              <button
                type="button"
                onMouseDown={keepSelection}
                onClick={() => exec('strikeThrough')}
                title="Strikethrough"
                aria-label="Strikethrough"
                aria-pressed={activeFormats.strikeThrough}
                className={activeFormats.strikeThrough ? 'active' : ''}
              >
                <Strikethrough size={15} />
              </button>
              <span className="notes-toolbar-sep" />
              <button
                type="button"
                onMouseDown={keepSelection}
                onClick={() => exec('justifyLeft')}
                title="Align left"
                aria-label="Align left"
                aria-pressed={activeFormats.justifyLeft}
                className={activeFormats.justifyLeft ? 'active' : ''}
              >
                <AlignLeft size={15} />
              </button>
              <button
                type="button"
                onMouseDown={keepSelection}
                onClick={() => exec('justifyCenter')}
                title="Align center"
                aria-label="Align center"
                aria-pressed={activeFormats.justifyCenter}
                className={activeFormats.justifyCenter ? 'active' : ''}
              >
                <AlignCenter size={15} />
              </button>
              <button
                type="button"
                onMouseDown={keepSelection}
                onClick={() => exec('justifyRight')}
                title="Align right"
                aria-label="Align right"
                aria-pressed={activeFormats.justifyRight}
                className={activeFormats.justifyRight ? 'active' : ''}
              >
                <AlignRight size={15} />
              </button>
              <span className="notes-toolbar-sep" />
              <button
                type="button"
                onMouseDown={keepSelection}
                onClick={() => exec('insertUnorderedList')}
                title="Bullet list"
                aria-label="Bullet list"
                aria-pressed={activeFormats.insertUnorderedList}
                className={activeFormats.insertUnorderedList ? 'active' : ''}
              >
                <List size={15} />
              </button>
              <button
                type="button"
                onMouseDown={keepSelection}
                onClick={() => exec('insertOrderedList')}
                title="Numbered list"
                aria-label="Numbered list"
                aria-pressed={activeFormats.insertOrderedList}
                className={activeFormats.insertOrderedList ? 'active' : ''}
              >
                <ListOrdered size={15} />
              </button>
              <span className="notes-toolbar-sep" />
              <button
                type="button"
                onMouseDown={keepSelection}
                onClick={handleHeading}
                title="Heading (H2)"
                aria-label="Heading"
                aria-pressed={activeFormats.heading}
                className={activeFormats.heading ? 'active' : ''}
              >
                <Heading2 size={15} />
              </button>
              <button
                type="button"
                onMouseDown={keepSelection}
                onClick={handleBlockquote}
                title="Blockquote"
                aria-label="Blockquote"
                aria-pressed={activeFormats.blockquote}
                className={activeFormats.blockquote ? 'active' : ''}
              >
                <Quote size={15} />
              </button>
              <button
                type="button"
                onMouseDown={keepSelection}
                onClick={handleLink}
                title="Add / remove link"
                aria-label="Add link"
              >
                <Link2 size={15} />
              </button>
              <span className="notes-toolbar-sep" />
              <button
                type="button"
                onMouseDown={keepSelection}
                onClick={handleClearFormatting}
                title="Clear formatting"
                aria-label="Clear formatting"
              >
                <RemoveFormatting size={15} />
              </button>
            </div>

            <div className="notes-surface">
              <label className="notes-label" htmlFor="note-title">Title</label>
              <input
                id="note-title"
                className="notes-title-input"
                value={draftTitle}
                onChange={(e) => setDraftTitle(e.target.value)}
                placeholder="Untitled note"
              />
              <div className="notes-rule" />

              <div
                ref={editorRef}
                className="notes-editor"
                contentEditable
                suppressContentEditableWarning
                role="textbox"
                aria-multiline="true"
                aria-label="Note body"
                data-placeholder={draftPrompt || 'Start writing…'}
                onInput={handleEditorInput}
                onKeyUp={updateActiveFormats}
                onMouseUp={updateActiveFormats}
                onSelect={updateActiveFormats}
              />
            </div>

            <footer className="notes-footer">
              <div className="notes-mood">
                <span className="notes-footer-label">Mood</span>
                {MOODS.map((m, i) => (
                  <button
                    key={i}
                    type="button"
                    className={`notes-mood-btn ${draftMood === i ? 'active' : ''}`}
                    onClick={() => setDraftMood(i)}
                    title={MOOD_LABELS[i]}
                    aria-label={MOOD_LABELS[i]}
                    aria-pressed={draftMood === i}
                  >
                    {m}
                  </button>
                ))}
              </div>

              <div className="notes-footer-right">
                {shareNote && <span className="notes-share-msg">{shareNote}</span>}
                <button
                  type="button"
                  className="notes-chip"
                  onClick={() => randomPrompt()}
                  title="Shuffle writing prompt"
                >
                  <RefreshCw size={12} />
                  Prompt
                </button>
                <button
                  type="button"
                  className="notes-chip"
                  onClick={() => setDraftSession((s) => (s === 'morning' ? 'evening' : 'morning'))}
                  title="Morning / evening"
                >
                  {draftSession === 'morning' ? <Sun size={12} /> : <Moon size={12} />}
                  {draftSession === 'morning' ? 'Morning' : 'Evening'}
                </button>
                <button
                  type="button"
                  className={`notes-chip ${draftStarred ? 'on' : ''}`}
                  onClick={() => setDraftStarred((s) => !s)}
                  aria-pressed={draftStarred}
                  title={draftStarred ? 'Unstar' : 'Star this entry'}
                >
                  <Star size={12} fill={draftStarred ? 'currentColor' : 'none'} />
                  {draftStarred ? 'Starred' : 'Star'}
                </button>
                {activeEntry && (
                  <button
                    type="button"
                    className="notes-chip notes-chip--danger"
                    onClick={() => deleteEntry(activeEntry.id)}
                    title="Delete entry"
                  >
                    <Trash2 size={12} />
                    Delete
                  </button>
                )}
                <span className="notes-wordcount">{wordCount} words</span>
              </div>
            </footer>
          </div>
        )}
      </main>
    </div>
  )
}
