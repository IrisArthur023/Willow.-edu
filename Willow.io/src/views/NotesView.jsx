import { useState, useEffect, useRef, useCallback, useMemo } from 'react'
import { Link, useLocation } from 'wouter'
import { useAuth } from '../AuthContext'
import { useTheme } from '../theme'
import { studyApi } from '../services/studyApi'
import Avatar from '../components/Avatar'
import {
  Search, Plus, Pin, Trash2, RotateCcw, Eye, EyeOff, Clock, BookOpen,
  AlertTriangle, CheckCircle, RefreshCw, X, Minus, Maximize2, Save,
  Undo2, Redo2, Mic, MicOff, Bold, Italic, Strikethrough, Underline, List,
  ListOrdered, CheckSquare, Quote, Heading1, Heading2, CalendarDays, Clock3, Link2,
  Table2, Code2, AlignLeft, AlignCenter, AlignRight, AlignJustify, Sun, Moon, PanelLeft, Printer,
  FilePlus2, FileDown, FolderOpen, Hash, Timer, Type, SpellCheck, Rows3,
  ChevronLeft, Replace, AtSign, Highlighter, Indent, Outdent,
} from 'lucide-react'
import './NotesView.css'

// ── Inline markdown renderer (zero external deps) ─────────────────────────────
function renderMarkdown(raw = '') {
  if (!raw) return ''
  const tmp = document.createElement('div')
  tmp.textContent = raw
  let html = tmp.innerHTML

  // Block-level markup is stashed behind placeholders so the inline passes
  // (and the newline → <br> step) cannot corrupt it.
  const blocks = []
  const stash = (markup) => {
    blocks.push(markup)
    return `\uE000${blocks.length - 1}\uE000`
  }

  html = html.replace(/```[^\n]*\n([\s\S]*?)```/g, (_, code) =>
    stash(`<pre><code>${code.replace(/\n$/, '')}</code></pre>`)
  )

  html = html
    .replace(/^######\s+(.+)$/gm, '<h6>$1</h6>')
    .replace(/^#####\s+(.+)$/gm,  '<h5>$1</h5>')
    .replace(/^####\s+(.+)$/gm,   '<h4>$1</h4>')
    .replace(/^###\s+(.+)$/gm,    '<h3>$1</h3>')
    .replace(/^##\s+(.+)$/gm,     '<h2>$1</h2>')
    .replace(/^#\s+(.+)$/gm,      '<h1>$1</h1>')
    .replace(/\[([^\]\n]+)\]\(([^)\s]+)\)/g, (_, label, url) => {
      const safe = /^(https?:|mailto:|#|\/)/i.test(url) ? url.replace(/"/g, '&quot;') : '#'
      return `<a href="${safe}" target="_blank" rel="noopener noreferrer">${label}</a>`
    })
    .replace(/\*\*\*(.+?)\*\*\*/g, '<strong><em>$1</em></strong>')
    .replace(/\*\*(.+?)\*\*/g,     '<strong>$1</strong>')
    .replace(/\*(.+?)\*/g,         '<em>$1</em>')
    .replace(/__(.+?)__/g,         '<u>$1</u>')
    .replace(/<u>(.+?)<\/u>/g,     '<u>$1</u>')
    .replace(/_(.+?)_/g,           '<em>$1</em>')
    .replace(/`([^`]+)`/g,         '<code>$1</code>')
    .replace(/~~(.+?)~~/g,         '<del>$1</del>')
    .replace(/==(.+?)==/g,         '<mark class="pill-highlight">$1</mark>')
    .replace(/^&gt;\s+(.+)$/gm,   '<blockquote>$1</blockquote>')
    .replace(/^---$/gm,            '<hr>')
    .replace(/^\s*[-*+]\s+\[ \]\s+(.+)$/gm, '<li class="doc-task-item"><span class="doc-task-box"></span><span>$1</span></li>')
    .replace(/^\s*[-*+]\s+\[[xX]\]\s+(.+)$/gm, '<li class="doc-task-item doc-task-checked"><span class="doc-task-box checked">✓</span><span>$1</span></li>')
    .replace(/^\s*[-*+]\s+(.+)$/gm, '<li>$1</li>')
    .replace(/^\s*\d+\.\s+(.+)$/gm, '<li data-ol>$1</li>')
    .replace(/(@[a-zA-Z0-9_\-\.\/]+|@\d{4}-\d{2}-\d{2}|@[A-Z][a-z]{2}\s+\d{1,2}(?:,\s+\d{4})?)/g, '<span class="te-mention-tag">$1</span>')

  // Pipe tables: header row, divider row, then body rows
  html = html.replace(/(?:^\|.+\|[ \t]*\n?){2,}/gm, block => {
    const rows = block.trim().split('\n').map(r => r.trim()).filter(Boolean)
    if (rows.length < 2) return block
    const cells = r => r.replace(/^\||\|$/g, '').split('|').map(c => c.trim())
    const divider = cells(rows[1])
    if (!divider.length || !divider.every(c => /^:?-{2,}:?$/.test(c))) return block
    const head = cells(rows[0]).map(c => `<th>${c}</th>`).join('')
    const body = rows.slice(2)
      .map(r => `<tr>${cells(r).map(c => `<td>${c}</td>`).join('')}</tr>`)
      .join('')
    return `\n${stash(`<table><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table>`)}\n`
  })

  html = html.replace(/(<li>[\s\S]*?<\/li>\n?)+/g, block =>
    block.includes('data-ol')
      ? `<ol>${block.replace(/ data-ol/g, '')}</ol>`
      : `<ul>${block}</ul>`
  )
  html = html.replace(/\n{2,}/g, '\n\n').replace(/\n/g, '<br>')

  const blockRe = /^(<h[1-6]|<ul|<ol|<blockquote|<hr|<pre|<table|\uE000)/
  html = html.split('<br>').map(l => {
    const t = l.trim()
    if (!t) return ''
    if (blockRe.test(t)) return t
    return `<p>${t}</p>`
  }).join('')

  return html.replace(/\uE000(\d+)\uE000/g, (_, i) => blocks[Number(i)] || '')
}

// ── Helpers ───────────────────────────────────────────────────────────────────
let tempNoteSeq = 0
const nextTempNoteId = () => `temp_${tempNoteSeq += 1}`

function formatBodyToHtml(raw = '') {
  if (!raw) return ''
  // If it already contains HTML block elements, return as is
  if (/<(p|div|h[1-6]|ul|ol|blockquote|pre)[\s>]/i.test(raw)) {
    return raw
  }
  return raw
    .split(/\r?\n\r?\n/)
    .map(para => {
      let html = para.trim()
      if (!html) return ''
      if (html.startsWith('# ')) return `<h1>${html.slice(2)}</h1>`
      if (html.startsWith('## ')) return `<h2>${html.slice(3)}</h2>`
      if (html.startsWith('> ')) return `<blockquote>${html.slice(2)}</blockquote>`
      html = html
        .replace(/\*\*(.+?)\*\*/g, '<b class="note-segment-bold">$1</b>')
        .replace(/\*(.+?)\*/g, '<i class="note-segment-italic">$1</i>')
        .replace(/__(.+?)__/g, '<u class="note-segment-underline">$1</u>')
        .replace(/<u>(.+?)<\/u>/g, '<u class="note-segment-underline">$1</u>')
        .replace(/~~(.+?)~~/g, '<s class="note-segment-strike">$1</s>')
        .replace(/==(.+?)==/g, '<mark class="note-segment-highlight">$1</mark>')
        .replace(/(@[a-zA-Z0-9_\-\.\/]+|@\d{4}-\d{2}-\d{2}|@[A-Z][a-z]{2}\s+\d{1,2}(?:,\s+\d{4})?)/g, '<span class="note-segment-mention">$1</span>')
        .replace(/\n/g, '<br>')
      return `<p>${html}</p>`
    })
    .filter(Boolean)
    .join('')
}

function deriveTitle(body = '') {
  const clean = String(body || '')
    .replace(/<style[^>]*>[\s\S]*?<\/style>/gi, '')
    .replace(/<[^>]+>/g, '\n')
    .replace(/&nbsp;/g, ' ')
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')

  for (const line of clean.split(/\r?\n/)) {
    const t = line
      .trim()
      .replace(/^#+\s*/, '')
      .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
      .replace(/^(\*\*|__|\*|_|~~|`)+|(\*\*|__|\*|_|~~|`)+$/g, '')
      .trim()
    if (t) return t
  }
  return 'Untitled'
}

function fmtRelative(ts) {
  if (!ts) return ''
  const d = new Date(ts)
  if (isNaN(d)) return ''
  const diff = (Date.now() - d.getTime()) / 1000
  if (diff < 60)    return 'just now'
  if (diff < 3600)  return `${Math.floor(diff / 60)}m ago`
  if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
}

const RIBBON_TABS = [
  { id: 'file',      label: 'File' },
  { id: 'home',      label: 'Home' },
  { id: 'insert',    label: 'Insert' },
  { id: 'layout',    label: 'Layout' },
  { id: 'reference', label: 'Reference' },
  { id: 'review',    label: 'Review' },
  { id: 'view',      label: 'View' },
]

const WindowMark = () => (
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="124 190 490 356" aria-hidden="true">
    <defs>
      <path id="nw-slab" d="M188 210 L331 407 C340 420 344 436 340 452 C338 459 335 465 331 470 L301 520 Q298 526 294 520 L160 326 C150 312 144 298 146 282 C148 268 154 258 162 248 Z" />
    </defs>
    <g fill="currentColor">
      <use href="#nw-slab" />
      <use href="#nw-slab" x="169" />
      <path d="M546 210 L585 262 C594 274 594 296 585 308 L548 365 Q546 368 544 365 L506 310 C497 297 497 275 507 262 Z" />
    </g>
  </svg>
)

// ── Ribbon primitives ─────────────────────────────────────────────────────────
function RibbonGroup({ label, children }) {
  return (
    <div className="rb-group">
      <div className="rb-group-items">{children}</div>
      <span className="rb-group-label">{label}</span>
    </div>
  )
}

function RibbonButton({ icon: Icon, label, onClick, active, disabled, title }) {
  return (
    <button
      type="button"
      className={`rb-btn${active ? ' rb-btn--active' : ''}`}
      onClick={onClick}
      disabled={disabled}
      title={title || label}
      aria-pressed={active === undefined ? undefined : active}
    >
      <Icon size={16} aria-hidden="true" />
      <span>{label}</span>
    </button>
  )
}

// ── Main component ────────────────────────────────────────────────────────────
export default function NotesView() {
  const { user } = useAuth()
  const { theme, toggleTheme } = useTheme()
  const [, setLocation] = useLocation()
  const uid = user?.uid || user?.id || ''

  const [notes,      setNotes]      = useState([])
  const [loading,    setLoading]    = useState(true)
  const [activeId,   setActiveId]   = useState(null)
  const [search,     setSearch]     = useState('')
  const [showTrash,  setShowTrash]  = useState(false)
  const [body,       setBody]       = useState('')
  const [saveState,  setSaveState]  = useState('saved')
  const [preview,    setPreview]    = useState(false)
  const [toast,      setToast]      = useState(null)
  const [tab,        setTab]        = useState('home')
  const [mobilePane, setMobilePane] = useState('list')

  // Window chrome
  const [notesPopupOpen, setNotesPopupOpen] = useState(false)
  const sidebarOpen = notesPopupOpen
  const setSidebarOpen = setNotesPopupOpen
  const [focusMode,   setFocusMode]   = useState(false)
  const [statusBar,   setStatusBar]   = useState(true)

  // Layout options
  const [fontSize,   setFontSize]   = useState(17)
  const [wideDoc,    setWideDoc]    = useState(false)
  const [spellCheck, setSpellCheck] = useState(true)

  // Transcription
  const [dictating, setDictating] = useState(false)

  // Undo/redo availability (mirrored into state so buttons re-render)
  const [canUndo, setCanUndo] = useState(false)
  const [canRedo, setCanRedo] = useState(false)

  // ── Floating capsule toolbar state (inspired by editor image) ──
  const [hoveredTooltip, setHoveredTooltip] = useState(null)
  const [tooltipPos, setTooltipPos]         = useState(0)
  const [styleMenuOpen, setStyleMenuOpen]   = useState(false)
  const [currentStyle, setCurrentStyle]     = useState('Style 01')
  const [textAlign, setTextAlign]           = useState('left')
  const [isBoldActive, setIsBoldActive]     = useState(false)
  const [isItalicActive, setIsItalicActive] = useState(false)
  const [isUnderlineActive, setIsUnderlineActive] = useState(false)
  const [isStrikeActive, setIsStrikeActive]       = useState(false)
  const [isHighlightActive, setIsHighlightActive] = useState(false)
  const [isWrapActive, setIsWrapActive]           = useState(false)
  const [isPlayingSpeech, setIsPlayingSpeech]     = useState(false)
  const styleMenuRef = useRef(null)
  const lastActiveId = useRef(null)

  const saveTimer    = useRef(null)
  const retryTimer   = useRef(null)
  const searchTimer  = useRef(null)
  const textareaRef  = useRef(null)
  const searchRef    = useRef(null)
  const pendingBody  = useRef('')
  const undoTimer    = useRef(null)
  const recognition  = useRef(null)
  const activeIdRef  = useRef(null)
  const dictateRef   = useRef(null)
  const saveRef      = useRef(null)
  const notesRef     = useRef([])
  const creatingTemp = useRef(null)
  const trashTimers  = useRef(new Map())

  // ── Undo / Redo stack ───────────────────────────────────────────────────────
  // Each entry: { text, selStart, selEnd }
  const undoStack  = useRef([])   // past states
  const redoStack  = useRef([])   // future states (cleared on new edit)
  const lastPushed = useRef(null) // avoid duplicate pushes

  function pushUndo(text, selStart = text.length, selEnd = text.length) {
    if (text === lastPushed.current) return
    lastPushed.current = text
    undoStack.current.push({ text, selStart, selEnd })
    if (undoStack.current.length > 200) undoStack.current.shift()
    redoStack.current = []
    setCanUndo(true)
    setCanRedo(false)
  }

  function resetHistory() {
    undoStack.current = []
    redoStack.current = []
    lastPushed.current = null
    setCanUndo(false)
    setCanRedo(false)
  }

  function applyHistoryState({ text, selStart, selEnd }) {
    pendingBody.current = text
    setBody(text)
    setNotes(prev => prev.map(n =>
      n.id === activeIdRef.current
        ? { ...n, body: text, title: deriveTitle(text), snippet: text.slice(0, 160).replace(/\n/g, ' '), updatedAt: new Date().toISOString() }
        : n
    ))
    setSaveState(text.trim() ? 'saving' : 'saved')
    clearTimeout(saveTimer.current)
    saveTimer.current = setTimeout(() => {
      const id = activeIdRef.current
      if (!id || !text.trim()) { setSaveState('saved'); return }
      if (id.startsWith('temp_')) createFromTemp(text, id)
      else doSave(id, text)
    }, 500)
    requestAnimationFrame(() => {
      const el = textareaRef.current
      if (!el) return
      el.focus()
      el.setSelectionRange(selStart, selEnd)
    })
  }

  function historyUndo() {
    if (editingLocked || undoStack.current.length === 0) return
    // Save current state to redo stack
    const el = textareaRef.current
    const cur = {
      text: pendingBody.current,
      selStart: el?.selectionStart ?? pendingBody.current.length,
      selEnd: el?.selectionEnd ?? pendingBody.current.length,
    }
    redoStack.current.push(cur)
    const prev = undoStack.current.pop()
    lastPushed.current = null
    setCanUndo(undoStack.current.length > 0)
    setCanRedo(true)
    applyHistoryState(prev)
  }

  function historyRedo() {
    if (editingLocked || redoStack.current.length === 0) return
    const el = textareaRef.current
    const cur = {
      text: pendingBody.current,
      selStart: el?.selectionStart ?? pendingBody.current.length,
      selEnd: el?.selectionEnd ?? pendingBody.current.length,
    }
    undoStack.current.push(cur)
    const next = redoStack.current.pop()
    lastPushed.current = null
    setCanUndo(true)
    setCanRedo(redoStack.current.length > 0)
    applyHistoryState(next)
  }

  // ── Floating toolbar handlers ──
  useEffect(() => {
    function handleClickOutside(e) {
      if (styleMenuRef.current && !styleMenuRef.current.contains(e.target)) {
        setStyleMenuOpen(false)
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [])

  useEffect(() => {
    return () => {
      if ('speechSynthesis' in window) {
        window.speechSynthesis.cancel()
      }
    }
  }, [])

  function checkSelectionStyles() {
    const el = textareaRef.current
    if (!el) return
    try {
      const isB = document.queryCommandState('bold')
      const isI = document.queryCommandState('italic')
      const isU = document.queryCommandState('underline')
      const isS = document.queryCommandState('strikeThrough')

      const sel = window.getSelection()
      let isHighlight = false
      let isWrap = false
      if (sel && sel.rangeCount > 0) {
        let node = sel.getRangeAt(0).commonAncestorContainer
        if (node.nodeType === Node.TEXT_NODE) node = node.parentElement
        if (node) {
          if (node.closest('.note-segment-highlight') || node.closest('mark')) isHighlight = true
          if (node.closest('.note-segment-wrap')) isWrap = true
        }
      }

      setIsBoldActive(Boolean(isB))
      setIsItalicActive(Boolean(isI))
      setIsUnderlineActive(Boolean(isU))
      setIsStrikeActive(Boolean(isS))
      setIsHighlightActive(Boolean(isHighlight))
      setIsWrapActive(Boolean(isWrap))
    } catch {
      // Ignore if document.queryCommandState is unavailable
    }
  }

  function toggleSegmentWrapper(className, tag = 'span') {
    const sel = window.getSelection()
    if (!sel || sel.rangeCount === 0) return
    const range = sel.getRangeAt(0)
    const editor = textareaRef.current
    if (!editor || !editor.contains(range.commonAncestorContainer)) return

    let parent = range.commonAncestorContainer
    if (parent.nodeType === Node.TEXT_NODE) parent = parent.parentElement

    const existing = parent.closest(`.${className}`) || (tag === 'mark' ? parent.closest('mark') : null)
    if (existing && editor.contains(existing)) {
      // Toggle off: unwrap element
      const p = existing.parentNode
      while (existing.firstChild) {
        p.insertBefore(existing.firstChild, existing)
      }
      p.removeChild(existing)
      return
    }

    if (range.collapsed) {
      const el = document.createElement(tag)
      el.className = className
      el.textContent = '\u200B'
      range.insertNode(el)
      range.selectNodeContents(el)
      range.collapse(false)
      sel.removeAllRanges()
      sel.addRange(range)
    } else {
      try {
        const el = document.createElement(tag)
        el.className = className
        el.appendChild(range.extractContents())
        range.insertNode(el)
        sel.selectAllChildren(el)
      } catch (err) {
        console.warn('wrap selection error:', err)
      }
    }
  }

  function insertMentionSegment(customText) {
    const sel = window.getSelection()
    if (!sel || sel.rangeCount === 0) return
    const range = sel.getRangeAt(0)
    const editor = textareaRef.current
    if (!editor || !editor.contains(range.commonAncestorContainer)) return

    const now = new Date()
    const dateStr = now.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
    const selectedText = range.toString().trim()
    const text = customText || (selectedText ? `@${selectedText}` : `@${dateStr}`)

    const span = document.createElement('span')
    span.className = 'note-segment-mention'
    span.textContent = text
    span.contentEditable = 'false'

    const space = document.createTextNode(' ')

    range.deleteContents()
    range.insertNode(space)
    range.insertNode(span)

    range.setStartAfter(space)
    range.setEndAfter(space)
    sel.removeAllRanges()
    sel.addRange(range)
  }

  function insertChecklistSegment() {
    const sel = window.getSelection()
    if (!sel || sel.rangeCount === 0) return
    const range = sel.getRangeAt(0)
    const editor = textareaRef.current
    if (!editor || !editor.contains(range.commonAncestorContainer)) return

    const item = document.createElement('div')
    item.className = 'note-segment-checklist-item'

    const box = document.createElement('span')
    box.className = 'note-segment-checkbox'
    box.contentEditable = 'false'
    box.onclick = (e) => {
      e.preventDefault()
      e.stopPropagation()
      const parent = e.currentTarget.closest('.note-segment-checklist-item')
      if (parent) {
        parent.classList.toggle('checked')
        handleEditorInput()
      }
    }

    const textNode = document.createTextNode(range.toString() || '\u200B')
    item.appendChild(box)
    item.appendChild(textNode)

    range.deleteContents()
    range.insertNode(item)
    range.selectNodeContents(item)
    range.collapse(false)
    sel.removeAllRanges()
    sel.addRange(range)
  }

  function applyStyleSegment(segmentType, payload) {
    if (editingLocked) return
    const editor = textareaRef.current
    if (!editor) return

    editor.focus()
    const sel = window.getSelection()
    if (!sel || sel.rangeCount === 0) return

    switch (segmentType) {
      case 'bold': {
        document.execCommand('bold', false, null)
        break
      }
      case 'italic': {
        document.execCommand('italic', false, null)
        break
      }
      case 'underline': {
        document.execCommand('underline', false, null)
        break
      }
      case 'strike': {
        document.execCommand('strikeThrough', false, null)
        break
      }
      case 'highlight': {
        toggleSegmentWrapper('note-segment-highlight', 'mark')
        break
      }
      case 'wrap': {
        toggleSegmentWrapper('note-segment-wrap', 'span')
        break
      }
      case 'mention': {
        insertMentionSegment(payload)
        break
      }
      case 'h1': {
        document.execCommand('formatBlock', false, '<h1>')
        break
      }
      case 'h2': {
        document.execCommand('formatBlock', false, '<h2>')
        break
      }
      case 'quote': {
        document.execCommand('formatBlock', false, '<blockquote>')
        break
      }
      case 'code': {
        document.execCommand('formatBlock', false, '<pre>')
        break
      }
      case 'p': {
        document.execCommand('formatBlock', false, '<p>')
        break
      }
      case 'bullet': {
        document.execCommand('insertUnorderedList', false, null)
        break
      }
      case 'number': {
        document.execCommand('insertOrderedList', false, null)
        break
      }
      case 'checklist': {
        insertChecklistSegment()
        break
      }
      case 'indent': {
        document.execCommand('indent', false, null)
        break
      }
      case 'outdent': {
        document.execCommand('outdent', false, null)
        break
      }
      case 'alignLeft': {
        document.execCommand('justifyLeft', false, null)
        setTextAlign('left')
        break
      }
      case 'alignCenter': {
        document.execCommand('justifyCenter', false, null)
        setTextAlign('center')
        break
      }
      case 'alignRight': {
        document.execCommand('justifyRight', false, null)
        setTextAlign('right')
        break
      }
      default:
        break
    }

    handleEditorInput()
    checkSelectionStyles()
  }

  function showTooltip(label, event) {
    const btn = event.currentTarget
    const wrapper = btn.closest('.doc-toolbar-wrapper') || btn.closest('.te-floating-bar-wrapper')
    if (wrapper) {
      const btnRect = btn.getBoundingClientRect()
      const wrapRect = wrapper.getBoundingClientRect()
      const center = btnRect.left + btnRect.width / 2 - wrapRect.left
      setTooltipPos(center)
    }
    setHoveredTooltip(label)
  }

  function hideTooltip() {
    setHoveredTooltip(null)
  }

  function toggleReadAloud() {
    if (!('speechSynthesis' in window)) {
      showToast('Speech playback is not supported in this browser')
      return
    }
    if (isPlayingSpeech) {
      window.speechSynthesis.cancel()
      setIsPlayingSpeech(false)
      return
    }
    const textToRead = (pendingBody.current || body).replace(/^[#>-]+\s*/gm, '').replace(/[*_`~=]/g, '').trim()
    if (!textToRead) {
      showToast('Note is empty')
      return
    }
    window.speechSynthesis.cancel()
    const utterance = new SpeechSynthesisUtterance(textToRead)
    utterance.rate = 1.0
    utterance.pitch = 1.0
    utterance.onend = () => setIsPlayingSpeech(false)
    utterance.onerror = () => setIsPlayingSpeech(false)
    setIsPlayingSpeech(true)
    window.speechSynthesis.speak(utterance)
    showToast('Reading note aloud…')
  }

  // ── Find / Replace state ────────────────────────────────────────────────────
  const [findOpen,       setFindOpen]       = useState(false)
  const [findQuery,      setFindQuery]      = useState('')
  const [replaceQuery,   setReplaceQuery]   = useState('')
  const [findMatchIdx,   setFindMatchIdx]   = useState(0)
  const [findCase,       setFindCase]       = useState(false)
  const findInputRef = useRef(null)

  useEffect(() => { activeIdRef.current = activeId }, [activeId])
  useEffect(() => { notesRef.current = notes }, [notes])

  // ── Load ────────────────────────────────────────────────────────────────────
  useEffect(() => {
    let alive = true
    if (!uid) return () => { alive = false }
    ;(async () => {
      await Promise.resolve() // let the effect body finish before touching state
      if (!alive) return
      setLoading(true)
      try {
        const list = await studyApi.getNotes(uid, { trash: showTrash })
        if (!alive) return
        const items = list || []
        setNotes(items)
        setLoading(false)
        const first = items[0]
        setActiveId(first ? first.id : null)
        const initialRaw = first ? first.body || '' : ''
        setBody(initialRaw)
        pendingBody.current = initialRaw
        setSaveState('saved')
        setPreview(false)
        resetHistory()
        requestAnimationFrame(() => {
          if (textareaRef.current) {
            lastActiveId.current = first ? first.id : null
            const html = formatBodyToHtml(initialRaw)
            textareaRef.current.innerHTML = html
            const plain = textareaRef.current.innerText || ''
            textareaRef.current.setAttribute('data-empty', !plain.trim() ? 'true' : 'false')
          }
        })
      } catch {
        if (alive) setLoading(false)
      }
    })()
    return () => { alive = false }
  }, [uid, showTrash])

  // ── Debounced search ────────────────────────────────────────────────────────
  const debouncedSearch = useCallback((q) => {
    clearTimeout(searchTimer.current)
    searchTimer.current = setTimeout(async () => {
      if (!uid) return
      try {
        const list = await studyApi.getNotes(uid, { q: q || undefined, trash: showTrash })
        setNotes(list || [])
      } catch { /* keep current list */ }
    }, 150)
  }, [uid, showTrash])

  // ── Save ────────────────────────────────────────────────────────────────────
  const doSave = useCallback(async (id, text) => {
    if (!id || !uid || id.startsWith('temp_')) return
    setSaveState('saving')
    try {
      const updated = await studyApi.updateNote(uid, id, { body: text })
      setNotes(prev => prev.map(n => n.id === id ? { ...n, ...updated } : n))
      setSaveState('saved')
    } catch {
      setSaveState('error')
      clearTimeout(retryTimer.current)
      retryTimer.current = setTimeout(() => saveRef.current?.(id, pendingBody.current), 3000)
    }
  }, [uid])

  useEffect(() => { saveRef.current = doSave }, [doSave])

  const createFromTemp = useCallback(async (text, id) => {
    const target = id || activeIdRef.current
    if (!uid || !target?.startsWith('temp_')) return
    // A create is already in flight for this scratch note; its completion will
    // persist the latest pendingBody, so a second create would duplicate the note.
    if (creatingTemp.current === target) return
    if (!notesRef.current.some(n => n.id === target)) return
    creatingTemp.current = target
    setSaveState('saving')
    try {
      const created = await studyApi.createNote(uid, {
        body: text,
        pinned: Boolean(notesRef.current.find(n => n.id === target)?.pinned),
      })
      const latest = pendingBody.current
      setNotes(prev => prev.map(n => n.id === target
        ? { ...n, ...created, body: latest, title: deriveTitle(latest), snippet: latest.slice(0, 160).replace(/\n/g, ' ') }
        : n
      ))
      activeIdRef.current = created.id
      setActiveId(created.id)
      if (latest && latest !== text) await doSave(created.id, latest)
      else setSaveState('saved')
    } catch { setSaveState('error') }
    finally { creatingTemp.current = null }
  }, [uid, doSave])

  function flushActive() {
    clearTimeout(saveTimer.current)
    if (!activeId) return
    if (activeId.startsWith('temp_')) {
      if (pendingBody.current.trim()) createFromTemp(pendingBody.current, activeId)
      return
    }
    doSave(activeId, pendingBody.current)
  }

  function saveNow() {
    if (!activeId || showTrash) return
    flushActive()
  }

  // ── Open / create ───────────────────────────────────────────────────────────
  function openNote(id) {
    if (activeId && activeId !== id) flushActive()
    const note = notes.find(n => n.id === id)
    setActiveId(id)
    const raw = note ? note.body || '' : ''
    setBody(raw)
    pendingBody.current = raw
    setSaveState('saved')
    setPreview(false)
    setMobilePane('editor')
    resetHistory()
    requestAnimationFrame(() => {
      if (textareaRef.current) {
        lastActiveId.current = id
        const html = formatBodyToHtml(raw)
        textareaRef.current.innerHTML = html
        const plain = textareaRef.current.innerText || ''
        textareaRef.current.setAttribute('data-empty', !plain.trim() ? 'true' : 'false')
        textareaRef.current.focus()
      }
    })
  }

  function newNote() {
    if (showTrash) return
    const now = new Date().toISOString()
    const tempId = nextTempNoteId()
    setNotes(prev => [{
      id: tempId, title: 'Untitled', snippet: '', body: '', pinned: false,
      updatedAt: now, created_at: now,
    }, ...prev])
    setActiveId(tempId)
    setBody('')
    pendingBody.current = ''
    setSaveState('saved')
    setPreview(false)
    setTab('home')
    setMobilePane('editor')
    resetHistory()
    requestAnimationFrame(() => {
      if (textareaRef.current) {
        lastActiveId.current = tempId
        textareaRef.current.innerHTML = ''
        textareaRef.current.setAttribute('data-empty', 'true')
        textareaRef.current.focus()
      }
    })
  }

  // Synchronize editor DOM when switching notes
  useEffect(() => {
    if (!textareaRef.current) return
    if (lastActiveId.current !== activeId) {
      lastActiveId.current = activeId
      const current = notes.find(n => n.id === activeId)
      const raw = current ? current.body || '' : ''
      const html = formatBodyToHtml(raw)
      textareaRef.current.innerHTML = html
      const plain = textareaRef.current.innerText || ''
      textareaRef.current.setAttribute('data-empty', !plain.trim() ? 'true' : 'false')
    }
  }, [activeId, notes])

  // ── Body & Rich editor change ───────────────────────────────────────────────
  function handleEditorInput() {
    const editor = textareaRef.current
    if (!editor || !activeId) return
    const html = editor.innerHTML
    const plainText = editor.innerText || ''

    pendingBody.current = html
    setBody(html)

    const isEmpty = !plainText.trim()
    editor.setAttribute('data-empty', isEmpty ? 'true' : 'false')

    setNotes(prev => prev.map(n =>
      n.id === activeId
        ? {
            ...n,
            body: html,
            title: deriveTitle(html),
            snippet: plainText.slice(0, 160).replace(/\n/g, ' '),
            updatedAt: new Date().toISOString()
          }
        : n
    ))

    setSaveState(plainText.trim() ? 'saving' : 'saved')
    clearTimeout(saveTimer.current)
    saveTimer.current = setTimeout(() => {
      if (!plainText.trim() || !activeId) { setSaveState('saved'); return }
      if (activeId.startsWith('temp_')) createFromTemp(html, activeId)
      else doSave(activeId, html)
    }, 500)
  }

  function handleBodyChange(val) {
    const id = activeId
    const el = textareaRef.current
    pushUndo(pendingBody.current, el?.selectionStart ?? pendingBody.current.length, el?.selectionEnd ?? pendingBody.current.length)
    setBody(val)
    pendingBody.current = val
    if (el && el.innerHTML !== val) {
      el.innerHTML = val
    }
    setSaveState(val.trim() ? 'saving' : 'saved')
    setNotes(prev => prev.map(n =>
      n.id === id
        ? { ...n, body: val, title: deriveTitle(val), snippet: val.replace(/<[^>]+>/g, '').slice(0, 160).replace(/\n/g, ' '), updatedAt: new Date().toISOString() }
        : n
    ))

    clearTimeout(saveTimer.current)
    saveTimer.current = setTimeout(() => {
      if (!val.trim() || !id) { setSaveState('saved'); return }
      if (id.startsWith('temp_')) createFromTemp(val, id)
      else doSave(id, val)
    }, 500)
  }

  function handleBlur() {
    if (!activeId || activeId.startsWith('temp_')) return
    const saved = notes.find(n => n.id === activeId)?.body || ''
    if (pendingBody.current !== saved) {
      clearTimeout(saveTimer.current)
      doSave(activeId, pendingBody.current)
    }
  }

  // ── Formatting (markdown) ───────────────────────────────────────────────────
  const activeNote = notes.find(n => n.id === activeId) || null
  const inTrash = Boolean(activeNote?.deletedAt || activeNote?.deleted_at)
  const editingLocked = !activeNote || inTrash || preview

  function editText(transform) {
    const el = textareaRef.current
    const value = pendingBody.current
    const start = el ? el.selectionStart : value.length
    const end = el ? el.selectionEnd : value.length
    // Push current state to undo stack before the edit
    pushUndo(value, start, end)
    const { text, selStart, selEnd } = transform(value, start, end)
    handleBodyChange(text)
    requestAnimationFrame(() => {
      const node = textareaRef.current
      if (!node) return
      node.focus()
      node.setSelectionRange(selStart, selEnd)
    })
  }

  // ── Inline wrap: toggles marker on/off ──────────────────────────────────────
  const wrap = (marker, placeholder = 'text') => editText((v, s, e) => {
    const selected = v.slice(s, e) || placeholder
    const mLen = marker.length

    // Detect if selection (or cursor neighbours) is already wrapped
    const before = v.slice(Math.max(0, s - mLen), s)
    const after  = v.slice(e, e + mLen)
    if (before === marker && after === marker) {
      // Remove the markers
      const text = v.slice(0, s - mLen) + selected + v.slice(e + mLen)
      return { text, selStart: s - mLen, selEnd: s - mLen + selected.length }
    }
    // Also check if selection itself starts/ends with the marker
    if (selected.startsWith(marker) && selected.endsWith(marker) && selected.length > mLen * 2) {
      const inner = selected.slice(mLen, selected.length - mLen)
      const text = v.slice(0, s) + inner + v.slice(e)
      return { text, selStart: s, selEnd: s + inner.length }
    }

    // Add markers
    const text = v.slice(0, s) + marker + selected + marker + v.slice(e)
    const offset = s + mLen
    return { text, selStart: offset, selEnd: offset + selected.length }
  })

  // ── Block prefix: smart toggle, respects other prefixes ────────────────────
  // "family" lets us know which prefixes conflict (h1/h2, bullet/number, etc.)
  const BLOCK_FAMILIES = {
    '# ':    ['# ', '## ', '### '],
    '## ':   ['# ', '## ', '### '],
    '### ':  ['# ', '## ', '### '],
    '- ':    ['- ', '* ', '+ '],
    '1. ':   [], // numbered — handled separately
    '> ':    ['> '],
  }

  const prefixLines = (prefix) => editText((v, s, e) => {
    const lineStart = v.lastIndexOf('\n', s - 1) + 1
    const nextBreak = v.indexOf('\n', e)
    const lineEnd = nextBreak === -1 ? v.length : nextBreak
    const block = v.slice(lineStart, lineEnd)
    const lines = block.split('\n')

    // Toggle off only when every line already has this exact prefix;
    // otherwise replace any sibling prefix (H1 ↔ H2, * bullet ↔ - bullet).
    const family = BLOCK_FAMILIES[prefix] ?? [prefix]
    const allHavePrefix = lines.every(line => line.startsWith(prefix))

    let processed
    if (allHavePrefix) {
      processed = lines.map(line => line.slice(prefix.length))
    } else {
      processed = lines.map(line => {
        let stripped = line
        for (const p of family) {
          if (stripped.startsWith(p)) { stripped = stripped.slice(p.length); break }
        }
        return prefix + stripped
      })
    }

    const joined = processed.join('\n')
    const text = v.slice(0, lineStart) + joined + v.slice(lineEnd)
    return { text, selStart: lineStart, selEnd: lineStart + joined.length }
  })

  // ── Numbered list: auto-increments each selected line ──────────────────────
  const numberedList = () => editText((v, s, e) => {
    const lineStart = v.lastIndexOf('\n', s - 1) + 1
    const nextBreak = v.indexOf('\n', e)
    const lineEnd = nextBreak === -1 ? v.length : nextBreak
    const block = v.slice(lineStart, lineEnd)
    const lines = block.split('\n')

    const allNumbered = lines.every(l => /^\d+\.\s/.test(l))
    let processed
    if (allNumbered) {
      processed = lines.map(l => l.replace(/^\d+\.\s/, ''))
    } else {
      let counter = 1
      processed = lines.map(l => {
        const stripped = l.replace(/^\d+\.\s/, '').replace(/^[-*+]\s/, '')
        return `${counter++}. ${stripped}`
      })
    }

    const joined = processed.join('\n')
    const text = v.slice(0, lineStart) + joined + v.slice(lineEnd)
    return { text, selStart: lineStart, selEnd: lineStart + joined.length }
  })

  // ── Checklist toggle: adds or clears - [ ] task boxes ──────────────────────
  const checklist = () => editText((v, s, e) => {
    const lineStart = v.lastIndexOf('\n', s - 1) + 1
    const nextBreak = v.indexOf('\n', e)
    const lineEnd = nextBreak === -1 ? v.length : nextBreak
    const block = v.slice(lineStart, lineEnd)
    const lines = block.split('\n')

    const allCheck = lines.every(l => /^-\s*\[[ xX]\]\s*/.test(l))
    let processed
    if (allCheck) {
      processed = lines.map(l => l.replace(/^-\s*\[[ xX]\]\s*/, ''))
    } else {
      processed = lines.map(l => {
        const stripped = l.replace(/^-\s*\[[ xX]\]\s*/, '').replace(/^[-*+]\s+/, '').replace(/^\d+\.\s+/, '')
        return `- [ ] ${stripped}`
      })
    }

    const joined = processed.join('\n')
    const text = v.slice(0, lineStart) + joined + v.slice(lineEnd)
    return { text, selStart: lineStart, selEnd: lineStart + joined.length }
  })

  // ── Indentation: Outdent / Indent lines ──────────────────────────────────────
  const indentLines = (indent = true) => editText((v, s, e) => {
    const lineStart = v.lastIndexOf('\n', s - 1) + 1
    const nextBreak = v.indexOf('\n', e)
    const lineEnd = nextBreak === -1 ? v.length : nextBreak
    const block = v.slice(lineStart, lineEnd)
    const lines = block.split('\n')

    let processed
    if (indent) {
      processed = lines.map(l => '    ' + l)
    } else {
      processed = lines.map(l => l.replace(/^( {1,4}|\t)/, ''))
    }

    const joined = processed.join('\n')
    const text = v.slice(0, lineStart) + joined + v.slice(lineEnd)
    return { text, selStart: lineStart, selEnd: lineStart + joined.length }
  })

  // ── Mention / Date tag insertion (@) ─────────────────────────────────────────
  function handleMentionInsert() {
    if (editingLocked) return
    const now = new Date()
    const dateStr = now.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
    const tag = `@${dateStr} `
    editText((v, s, e) => {
      const selected = v.slice(s, e)
      if (selected) {
        const snippet = `@${selected} `
        const text = v.slice(0, s) + snippet + v.slice(e)
        return { text, selStart: s + snippet.length, selEnd: s + snippet.length }
      }
      const text = v.slice(0, s) + tag + v.slice(e)
      return { text, selStart: s + tag.length, selEnd: s + tag.length }
    })
  }

  const insert = (snippet, caretOffset = snippet.length) => editText((v, s, e) => {
    const text = v.slice(0, s) + snippet + v.slice(e)
    return { text, selStart: s + caretOffset, selEnd: s + caretOffset }
  })

  function insertLink() {
    const el = textareaRef.current
    const v = pendingBody.current
    const s = el?.selectionStart ?? v.length
    const e = el?.selectionEnd ?? v.length
    const label = v.slice(s, e) || 'link text'
    const url = window.prompt('Link URL', 'https://')
    if (!url) return
    pushUndo(v, s, e)
    const snippet = `[${label}](${url})`
    handleBodyChange(v.slice(0, s) + snippet + v.slice(e))
    requestAnimationFrame(() => {
      const node = textareaRef.current
      if (!node) return
      node.focus()
      node.setSelectionRange(s + 1, s + 1 + label.length)
    })
  }

  function insertTable() {
    editText((v, s, e) => {
      const snippet = '\n| Column 1 | Column 2 | Column 3 |\n| --- | --- | --- |\n|  |  |  |\n'
      const text = v.slice(0, s) + snippet + v.slice(e)
      const start = s + 3
      return { text, selStart: start, selEnd: start + 'Column 1'.length }
    })
  }

  function insertCode() {
    const el = textareaRef.current
    const v = pendingBody.current
    const s = el?.selectionStart ?? v.length
    const e = el?.selectionEnd ?? v.length
    const selected = v.slice(s, e)
    if (selected && !selected.includes('\n')) {
      // Inline code
      wrap('`')
    } else {
      // Block code fence
      insert('\n```\n' + (selected || '') + '\n```\n', 5)
    }
  }

  // ── Find / Replace logic ─────────────────────────────────────────────────────
  const findMatches = useMemo(() => {
    if (!findQuery || !body) return []
    try {
      const flags = findCase ? 'g' : 'gi'
      const re = new RegExp(findQuery.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), flags)
      const matches = []
      let m
      while ((m = re.exec(body)) !== null) {
        matches.push({ start: m.index, end: m.index + m[0].length })
      }
      return matches
    } catch { return [] }
  }, [findQuery, body, findCase])

  const findMatchCount = findMatches.length
  const findActiveIdx = findMatchCount ? Math.min(findMatchIdx, findMatchCount - 1) : 0

  function openFind() {
    if (!activeNote || inTrash) return
    if (preview) setPreview(false)
    setFindOpen(true)
    requestAnimationFrame(() => findInputRef.current?.focus())
  }

  function closeFind() {
    setFindOpen(false)
    setFindQuery('')
    setReplaceQuery('')
    requestAnimationFrame(() => textareaRef.current?.focus())
  }

  function findNext(delta = 1) {
    if (findMatches.length === 0) return
    const next = (findActiveIdx + delta + findMatches.length) % findMatches.length
    setFindMatchIdx(next)
    const m = findMatches[next]
    const el = textareaRef.current
    if (el) {
      el.focus()
      el.setSelectionRange(m.start, m.end)
      // Scroll the textarea to the match
      const linesBefore = body.slice(0, m.start).split('\n').length
      const lineHeight = parseFloat(getComputedStyle(el).lineHeight) || 24
      el.scrollTop = Math.max(0, (linesBefore - 3) * lineHeight)
    }
  }

  function replaceOne() {
    if (editingLocked || findMatches.length === 0 || !findQuery) return
    const m = findMatches[findActiveIdx]
    const newText = body.slice(0, m.start) + replaceQuery + body.slice(m.end)
    pushUndo(body, m.start, m.end)
    handleBodyChange(newText)
    setFindMatchIdx(0)
  }

  function replaceAll() {
    if (editingLocked || !findQuery || !body) return
    try {
      const flags = findCase ? 'g' : 'gi'
      const re = new RegExp(findQuery.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), flags)
      const newText = body.replace(re, replaceQuery)
      if (newText !== body) {
        pushUndo(body, 0, 0)
        handleBodyChange(newText)
        setFindMatchIdx(0)
      }
    } catch { /* invalid regex — ignore */ }
  }

  // ── Transcription ───────────────────────────────────────────────────────────
  useEffect(() => {
    dictateRef.current = (text) => {
      if (!activeIdRef.current) return
      const current = pendingBody.current
      const spacer = current && !/\s$/.test(current) ? ' ' : ''
      handleBodyChange(current + spacer + text.trim())
    }
  })

  useEffect(() => () => { recognition.current?.stop() }, [])

  function stopDictation() {
    try { recognition.current?.stop() } catch { /* already stopped */ }
    recognition.current = null
    setDictating(false)
  }

  function toggleDictation() {
    if (dictating) { stopDictation(); return }
    if (!activeIdRef.current) { showToast('Open a note before starting transcription.'); return }
    const current = notesRef.current.find(n => n.id === activeIdRef.current)
    if (current?.deletedAt || current?.deleted_at) { showToast('Restore this note before dictating.'); return }
    if (preview) { showToast('Switch to edit view to dictate.'); return }
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition
    if (!SR) { showToast('Live transcription is not supported in this browser.'); return }

    const rec = new SR()
    rec.continuous = true
    rec.interimResults = false
    rec.lang = 'en-US'
    rec.onresult = (event) => {
      for (let i = event.resultIndex; i < event.results.length; i += 1) {
        if (event.results[i].isFinal) dictateRef.current?.(event.results[i][0].transcript)
      }
    }
    rec.onerror = (event) => {
      recognition.current = null
      setDictating(false)
      showToast(event.error === 'not-allowed' ? 'Microphone permission was denied.' : 'Transcription stopped.')
    }
    rec.onend = () => {
      recognition.current = null
      setDictating(false)
    }
    try {
      rec.start()
      recognition.current = rec
      setDictating(true)
      showToast('Listening — speak to transcribe into this note.')
    } catch {
      showToast('Could not start transcription.')
    }
  }

  // ── Pin / trash / restore ──────────────────────────────────────────────────
  async function togglePin(id) {
    const note = notes.find(n => n.id === id)
    if (!note) return
    const next = !note.pinned
    setNotes(prev => [...prev.map(n => n.id === id ? { ...n, pinned: next } : n)].sort((a, b) => {
      if (a.pinned !== b.pinned) return b.pinned ? 1 : -1
      return (b.updatedAt || '').localeCompare(a.updatedAt || '')
    }))
    if (id.startsWith('temp_')) return // carried over when the note is first saved
    try { await studyApi.updateNote(uid, id, { pinned: next }) }
    catch { setNotes(prev => prev.map(n => n.id === id ? { ...n, pinned: note.pinned } : n)) }
  }

  function trashNote(id) {
    const note = notes.find(n => n.id === id)
    if (!note) return
    stopDictation()
    if (id.startsWith('temp_')) {
      setNotes(prev => prev.filter(n => n.id !== id))
      if (activeId === id) { setActiveId(null); setBody(''); pendingBody.current = ''; setMobilePane('list') }
      return
    }

    setNotes(prev => prev.filter(n => n.id !== id))
    const remaining = notes.filter(n => n.id !== id)
    if (activeId === id) {
      const next = remaining[0] || null
      setActiveId(next ? next.id : null)
      setBody(next ? next.body || '' : '')
      pendingBody.current = next ? next.body || '' : ''
      if (!next) setMobilePane('list')
    }

    let undone = false
    const timer = setTimeout(async () => {
      trashTimers.current.delete(id)
      if (!undone) {
        try { await studyApi.deleteNote(uid, id) } catch { /* ignore */ }
      }
    }, 5000)
    trashTimers.current.set(id, timer)

    showToast(`"${deriveTitle(note.body || '')}" moved to Trash`, () => {
      undone = true
      clearTimeout(timer)
      trashTimers.current.delete(id)
      setNotes(prev => [note, ...prev].sort((a, b) => {
        if (a.pinned !== b.pinned) return b.pinned ? 1 : -1
        return (b.updatedAt || '').localeCompare(a.updatedAt || '')
      }))
      setActiveId(id)
      setBody(note.body || '')
      pendingBody.current = note.body || ''
    })
  }

  async function restoreNote(id) {
    // Cancel the pending soft-delete so a quick restore isn't undone by it.
    const pending = trashTimers.current.get(id)
    if (pending) { clearTimeout(pending); trashTimers.current.delete(id) }
    try {
      const restored = await studyApi.restoreNote(uid, id)
      const list = await studyApi.getNotes(uid, { trash: true })
      setNotes(list || [])
      const next = (list || [])[0] || null
      setActiveId(next ? next.id : null)
      setBody(next ? next.body || '' : '')
      pendingBody.current = next ? next.body || '' : ''
      setPreview(false)
      resetHistory()
      showToast(`"${deriveTitle(restored?.body || '')}" restored`)
    } catch { showToast('Could not restore note') }
  }

  async function permanentDelete(id) {
    if (!window.confirm('Permanently delete this note? This cannot be undone.')) return
    const pending = trashTimers.current.get(id)
    if (pending) { clearTimeout(pending); trashTimers.current.delete(id) }
    try {
      await studyApi.permanentDeleteNote(uid, id)
      const remaining = notes.filter(n => n.id !== id)
      setNotes(remaining)
      if (activeId === id) {
        setActiveId(remaining[0]?.id || null)
        setBody(remaining[0]?.body || '')
        pendingBody.current = remaining[0]?.body || ''
        if (!remaining.length) setMobilePane('list')
      }
    } catch { showToast('Could not delete note') }
  }

  async function emptyTrash() {
    if (!window.confirm('Permanently delete ALL trashed notes? This cannot be undone.')) return
    trashTimers.current.forEach(timer => clearTimeout(timer))
    trashTimers.current.clear()
    await Promise.allSettled(notes.map(n => studyApi.permanentDeleteNote(uid, n.id)))
    setNotes([])
    setActiveId(null)
    setBody('')
    pendingBody.current = ''
  }

  // ── Toast ───────────────────────────────────────────────────────────────────
  function showToast(msg, action) {
    clearTimeout(undoTimer.current)
    setToast({ msg, action })
    undoTimer.current = setTimeout(() => setToast(null), 5000)
  }

  // ── Export / print ──────────────────────────────────────────────────────────
  function exportNote() {
    if (!activeNote) return
    const fname = `${deriveTitle(pendingBody.current || '').replace(/[^a-z0-9_-]/gi, '_') || 'note'}.md`
    const blob = new Blob([pendingBody.current], { type: 'text/markdown' })
    const url = URL.createObjectURL(blob)
    const a = Object.assign(document.createElement('a'), { href: url, download: fname })
    document.body.appendChild(a)
    a.click()
    document.body.removeChild(a)
    URL.revokeObjectURL(url)
  }

  function printNote() {
    if (!activeNote) return
    const wasPreview = preview
    setPreview(true)
    setTimeout(() => {
      window.print()
      if (!wasPreview) setPreview(false)
    }, 180)
  }

  function focusSearch() {
    setSidebarOpen(true)
    setMobilePane('list')
    requestAnimationFrame(() => searchRef.current?.focus())
  }

  function showAllNotes() {
    setSidebarOpen(true)
    setMobilePane('list')
    if (search) {
      setSearch('')
      debouncedSearch('')
    }
  }

  function toggleTrash() {
    stopDictation()
    setShowTrash(v => !v)
    setActiveId(null)
    setBody('')
    pendingBody.current = ''
    setPreview(false)
  }

  // Warn on leave with unsaved changes
  useEffect(() => {
    const handler = (e) => {
      if (saveState === 'saving' || saveState === 'error') { e.preventDefault(); e.returnValue = '' }
    }
    window.addEventListener('beforeunload', handler)
    return () => window.removeEventListener('beforeunload', handler)
  }, [saveState])

  // Keyboard shortcuts
  useEffect(() => {
    function onKey(e) {
      const mod = e.ctrlKey || e.metaKey
      const target = e.target
      const inField = target && target !== textareaRef.current &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)
      if (mod && e.key.toLowerCase() === 'k') { e.preventDefault(); focusSearch(); return }
      if (mod && e.key.toLowerCase() === 's') { e.preventDefault(); saveNow(); return }
      if (mod && e.key.toLowerCase() === 'f') { e.preventDefault(); openFind(); return }
      if (mod && e.key.toLowerCase() === 'z' && !e.shiftKey && !inField) { e.preventDefault(); historyUndo(); return }
      if (((mod && e.key.toLowerCase() === 'y') || (mod && e.shiftKey && e.key.toLowerCase() === 'z')) && !inField) {
        e.preventDefault(); historyRedo(); return
      }
      // Formatting shortcuts (only when textarea is focused)
      if (mod && document.activeElement === textareaRef.current && !editingLocked) {
        if (e.key.toLowerCase() === 'b') { e.preventDefault(); wrap('**'); return }
        if (e.key.toLowerCase() === 'i') { e.preventDefault(); wrap('*'); return }
        if (e.key.toLowerCase() === 'u') { e.preventDefault(); wrap('__'); return }
      }
      if (e.key === 'Escape') {
        if (notesPopupOpen) { setNotesPopupOpen(false); return }
        if (findOpen) { closeFind(); return }
        if (focusMode) { setFocusMode(false); return }
        if (document.activeElement === searchRef.current) { setSearch(''); debouncedSearch(''); return }
        if (preview) { setPreview(false); return }
      }
      if (e.key === 'Enter' && findOpen && document.activeElement === findInputRef.current) {
        e.preventDefault()
        findNext(e.shiftKey ? -1 : 1)
        return
      }
      if (mod && e.shiftKey && e.key.toLowerCase() === 'p') { e.preventDefault(); if (activeId) togglePin(activeId); return }
      if (mod && e.shiftKey && e.key === 'Backspace') { e.preventDefault(); if (activeId) trashNote(activeId); return }
      if (mod && e.shiftKey && e.key.toLowerCase() === 'm') { e.preventDefault(); if (activeNote) setPreview(v => !v) }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  // Auto-grow the document textarea to fit its content
  useEffect(() => {
    const el = textareaRef.current
    if (!el || preview) return
    el.style.height = 'auto'
    el.style.height = `${el.scrollHeight}px`
  }, [body, activeId, preview, fontSize, wideDoc, sidebarOpen, focusMode])

  const wordCount = body.trim() === '' ? 0 : body.trim().split(/\s+/).length
  const readingMinutes = Math.max(1, Math.ceil(wordCount / 200))
  const mdHtml = useMemo(() => (preview ? renderMarkdown(body) : ''), [preview, body])

  return (
    <div className={`notes-app${focusMode ? ' notes-app--focus' : ''}`}>

      {/* ── Modern App Header ── */}
      <header className="te-app-header">
        <div className="te-header-brand-group">
          <Link href="/calendar" className="te-back-link" title="Back to Student Planner">
            <span className="nw-emblem"><WindowMark /></span>
            <span className="te-brand-text">
                      <svg className="w-mark" xmlns="http://www.w3.org/2000/svg" viewBox="124 190 490 356" aria-label="Willow">
          <defs>
            <path id="slab-a2" d="M188 210 L331 407 C340 420 344 436 340 452 C338 459 335 465 331 470 L301 520 Q298 526 294 520 L160 326 C150 312 144 298 146 282 C148 268 154 258 162 248 Z" />
          </defs>
          <g fill="currentColor">
            <use href="#slab-a2" /><use href="#slab-a2" x="169" />
            <path d="M546 210 L585 262 C594 274 594 296 585 308 L548 365 Q546 368 544 365 L506 310 C497 297 497 275 507 262 Z" />
          </g>
        </svg>

            </span>
          </Link>
          <button
            type="button"
            className={`te-sidebar-toggle-pill ${notesPopupOpen ? 'active' : ''}`}
            onClick={() => setNotesPopupOpen(v => !v)}
            title={notesPopupOpen ? 'Close notes window' : 'Browse notes'}
            aria-expanded={notesPopupOpen}
          >
            <FolderOpen size={14} aria-hidden="true" />
            <span>{notes.length} note{notes.length !== 1 ? 's' : ''}</span>
          </button>
        </div>

        <div className="te-header-center">
          <div className="te-search-pill">
            <Search size={13} className="te-search-icon" aria-hidden="true" />
            <input
              ref={searchRef}
              type="search"
              className="te-search-input"
              placeholder="Search notes (Ctrl+K)"
              value={search}
              aria-label="Search notes"
              onChange={e => { setSearch(e.target.value); debouncedSearch(e.target.value) }}
            />
            {search && (
              <button
                type="button"
                className="te-search-clear"
                onClick={() => { setSearch(''); debouncedSearch('') }}
                aria-label="Clear search"
              >
                <X size={11} aria-hidden="true" />
              </button>
            )}
          </div>
        </div>

        <div className="te-header-actions">
          <SaveIndicator state={saveState} />

          <button
            type="button"
            className="te-action-btn"
            onClick={newNote}
            disabled={showTrash}
            title="Create new note"
          >
            <Plus size={14} aria-hidden="true" />
            <span className="te-btn-label">New</span>
          </button>

          <button
            type="button"
            className={`te-action-btn${preview ? ' active' : ''}`}
            onClick={() => setPreview(v => !v)}
            disabled={!activeNote}
            title={preview ? 'Switch to Edit' : 'Markdown Preview (Shift+Ctrl+M)'}
            aria-label={preview ? 'Switch to Edit' : 'Markdown Preview'}
          >
            {preview ? <EyeOff size={14} aria-hidden="true" /> : <Eye size={14} aria-hidden="true" />}
          </button>

          <button
            type="button"
            className={`te-action-btn${dictating ? ' is-live' : ''}`}
            onClick={toggleDictation}
            title={dictating ? 'Stop speech dictation' : 'Speech-to-text dictation'}
            aria-label={dictating ? 'Stop dictation' : 'Speech dictation'}
          >
            {dictating ? <MicOff size={14} aria-hidden="true" /> : <Mic size={14} aria-hidden="true" />}
          </button>

          <button
            type="button"
            className="te-action-btn"
            onClick={openFind}
            disabled={!activeNote || inTrash}
            title="Find & Replace (Ctrl+F)"
            aria-label="Find and replace"
          >
            <Search size={14} aria-hidden="true" />
          </button>

          <button
            type="button"
            className="te-action-btn"
            onClick={historyUndo}
            disabled={editingLocked || !canUndo}
            title="Undo (Ctrl+Z)"
            aria-label="Undo"
          >
            <Undo2 size={14} aria-hidden="true" />
          </button>

          <button
            type="button"
            className="te-action-btn"
            onClick={historyRedo}
            disabled={editingLocked || !canRedo}
            title="Redo (Ctrl+Y)"
            aria-label="Redo"
          >
            <Redo2 size={14} aria-hidden="true" />
          </button>

          <button
            type="button"
            className="te-action-btn"
            onClick={() => setFocusMode(v => !v)}
            title={focusMode ? 'Exit focus mode' : 'Focus mode'}
            aria-label="Toggle focus mode"
          >
            <Maximize2 size={13} aria-hidden="true" />
          </button>

          <button
            type="button"
            className="te-action-btn"
            onClick={toggleTheme}
            title={`Switch to ${theme === 'light' ? 'dark' : 'light'} tone`}
            aria-label={`Switch to ${theme === 'light' ? 'dark' : 'light'} tone`}
          >
            {theme === 'light' ? <Moon size={14} aria-hidden="true" /> : <Sun size={14} aria-hidden="true" />}
          </button>

          <Link href="/settings/profile" className="nw-avatar-link" title="Profile and preferences">
            <Avatar user={user} size={26} />
          </Link>
        </div>
      </header>

      {/* ── Notes Pop-up Window ── */}
      {notesPopupOpen && !focusMode && (
        <div
          className="notes-popup-backdrop"
          onClick={() => setNotesPopupOpen(false)}
          role="presentation"
        >
          <div
            className="notes-popup-window"
            onClick={e => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-label="Notes browser"
          >
            <div className="notes-popup-header">
              <div className="notes-popup-title-group">
                <FolderOpen size={16} className="notes-popup-icon" aria-hidden="true" />
                <h2>
                  {showTrash ? 'Trash' : 'All Notes'}
                  <span className="notes-count">{notes.length}</span>
                </h2>
              </div>

              <div className="notes-popup-actions">
                <button
                  type="button"
                  className="notes-popup-tool-btn"
                  onClick={() => {
                    newNote()
                    setNotesPopupOpen(false)
                  }}
                  disabled={showTrash}
                  title="New note"
                  aria-label="New note"
                >
                  <Plus size={14} aria-hidden="true" />
                  <span>New</span>
                </button>
                <button
                  type="button"
                  className={`notes-popup-tool-btn${showTrash ? ' active' : ''}`}
                  onClick={toggleTrash}
                  title={showTrash ? 'Back to notes' : 'Open trash'}
                  aria-label={showTrash ? 'Back to notes' : 'Open trash'}
                  aria-pressed={showTrash}
                >
                  <Trash2 size={13} aria-hidden="true" />
                  <span>{showTrash ? 'Notes' : 'Trash'}</span>
                </button>
                <button
                  type="button"
                  className="notes-popup-close-btn"
                  onClick={() => setNotesPopupOpen(false)}
                  title="Close (Esc)"
                  aria-label="Close notes window"
                >
                  <X size={16} aria-hidden="true" />
                </button>
              </div>
            </div>

            <div className="notes-popup-search">
              <Search size={14} className="notes-popup-search-icon" aria-hidden="true" />
              <input
                type="search"
                placeholder="Search or filter notes…"
                value={search}
                aria-label="Search notes in window"
                onChange={e => { setSearch(e.target.value); debouncedSearch(e.target.value) }}
                autoFocus
              />
              {search && (
                <button
                  type="button"
                  className="notes-popup-search-clear"
                  onClick={() => { setSearch(''); debouncedSearch('') }}
                  aria-label="Clear filter"
                >
                  <X size={12} aria-hidden="true" />
                </button>
              )}
            </div>

            {showTrash && notes.length > 0 && (
              <button type="button" className="notes-empty-trash" onClick={emptyTrash}>Empty trash</button>
            )}

            <div className="notes-list" role="list">
              {loading ? (
                <p className="notes-list-loading" aria-live="polite">Loading…</p>
              ) : notes.length === 0 ? (
                <div className="notes-empty">
                  {showTrash ? <Trash2 size={24} strokeWidth={1.2} aria-hidden="true" /> : <BookOpen size={24} strokeWidth={1.2} aria-hidden="true" />}
                  <p>{showTrash ? 'Trash is empty' : search ? `No notes match "${search}"` : 'No notes yet'}</p>
                  {!showTrash && !search && (
                    <button
                      type="button"
                      className="notes-empty-btn"
                      onClick={() => {
                        newNote()
                        setNotesPopupOpen(false)
                      }}
                    >
                      <Plus size={13} aria-hidden="true" /> New note
                    </button>
                  )}
                </div>
              ) : (
                notes.map(note => (
                  <NoteCard
                    key={note.id}
                    note={note}
                    active={note.id === activeId}
                    showTrash={showTrash}
                    onOpen={() => {
                      openNote(note.id)
                      setNotesPopupOpen(false)
                    }}
                    onPin={() => togglePin(note.id)}
                    onTrash={() => trashNote(note.id)}
                    onRestore={() => restoreNote(note.id)}
                    onPermDelete={() => permanentDelete(note.id)}
                  />
                ))
              )}
            </div>

            <div className="notes-popup-footer">
              <span>Press <kbd>Esc</kbd> to close</span>
              <span>{notes.length} note{notes.length !== 1 ? 's' : ''}</span>
            </div>
          </div>
        </div>
      )}

      {/* ── Main Workspace ── */}
      <div className="nw-workspace">
        <main className="editor-workspace" aria-label="Note editor">
          {activeNote ? (
            <div className="te-canvas-area">
              {/* ── Document Top Toolbar (Segmented, sleek UI inspired by image) ── */}
              <div className="doc-toolbar-wrapper">
                {/* Floating tooltip above active or hovered tool */}
                {hoveredTooltip && (
                  <div
                    className="doc-floating-tooltip"
                    style={{ left: `${tooltipPos}px` }}
                    role="tooltip"
                  >
                    {hoveredTooltip}
                  </div>
                )}

                <div className="doc-toolbar" role="toolbar" aria-label="Text formatting">
                  {/* Segment 1: @ (Mention / Date insertion) */}
                  <div className="tb-group">
                    <button
                      type="button"
                      className="tb-btn tb-btn-at"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => applyStyleSegment('mention')}
                      onMouseEnter={(e) => showTooltip('Insert Mention / Date (@)', e)}
                      onMouseLeave={hideTooltip}
                      disabled={editingLocked}
                      aria-label="Insert Mention or Date"
                    >
                      <AtSign size={16} strokeWidth={1.9} />
                    </button>
                  </div>

                  <div className="tb-divider" aria-hidden="true" />

                  {/* Segment 2: B, I, U, S, A, Highlighter */}
                  <div className="tb-group">
                    <button
                      type="button"
                      className={`tb-btn tb-glyph-btn ${isBoldActive ? 'active' : ''}`}
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => applyStyleSegment('bold')}
                      onMouseEnter={(e) => showTooltip('Bold (Ctrl+B)', e)}
                      onMouseLeave={hideTooltip}
                      disabled={editingLocked}
                      aria-label="Bold"
                    >
                      <span className="tb-glyph tb-glyph-b">B</span>
                    </button>

                    <button
                      type="button"
                      className={`tb-btn tb-glyph-btn ${isItalicActive ? 'active' : ''}`}
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => applyStyleSegment('italic')}
                      onMouseEnter={(e) => showTooltip('Italic (Ctrl+I)', e)}
                      onMouseLeave={hideTooltip}
                      disabled={editingLocked}
                      aria-label="Italic"
                    >
                      <span className="tb-glyph tb-glyph-i">I</span>
                    </button>

                    <button
                      type="button"
                      className={`tb-btn tb-glyph-btn ${isUnderlineActive ? 'active' : ''}`}
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => applyStyleSegment('underline')}
                      onMouseEnter={(e) => showTooltip('Underline (Ctrl+U)', e)}
                      onMouseLeave={hideTooltip}
                      disabled={editingLocked}
                      aria-label="Underline"
                    >
                      <span className="tb-glyph tb-glyph-u">U</span>
                    </button>

                    <button
                      type="button"
                      className={`tb-btn tb-glyph-btn ${isStrikeActive ? 'active' : ''}`}
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => applyStyleSegment('strike')}
                      onMouseEnter={(e) => showTooltip('Strikethrough', e)}
                      onMouseLeave={hideTooltip}
                      disabled={editingLocked}
                      aria-label="Strikethrough"
                    >
                      <span className="tb-glyph tb-glyph-s">S</span>
                    </button>

                    {/* Text Style / Heading Toggle (A with underline bar) */}
                    <div className="tb-style-wrap" ref={styleMenuRef}>
                      <button
                        type="button"
                        className={`tb-btn tb-glyph-btn ${styleMenuOpen ? 'active' : ''}`}
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => setStyleMenuOpen(v => !v)}
                        onMouseEnter={(e) => showTooltip('Text Style Presets', e)}
                        onMouseLeave={hideTooltip}
                        disabled={editingLocked}
                        aria-haspopup="true"
                        aria-expanded={styleMenuOpen}
                        aria-label="Text Style Presets"
                      >
                        <span className="tb-glyph tb-glyph-a">
                          A
                          <span className="tb-glyph-a-bar" />
                        </span>
                      </button>

                      {styleMenuOpen && (
                        <div className="tb-style-dropdown" role="menu">
                          <button
                            type="button"
                            onMouseDown={(e) => e.preventDefault()}
                            onClick={() => { setStyleMenuOpen(false); applyStyleSegment('p'); }}
                            className="tb-style-item"
                          >
                            <span className="tb-style-title">Normal Text</span>
                            <span className="tb-style-sample">Paragraph</span>
                          </button>
                          <button
                            type="button"
                            onMouseDown={(e) => e.preventDefault()}
                            onClick={() => { setStyleMenuOpen(false); applyStyleSegment('h1'); }}
                            className="tb-style-item"
                          >
                            <span className="tb-style-title" style={{ fontSize: '1.05rem', fontWeight: 700 }}>Heading 1</span>
                            <span className="tb-style-sample">Title</span>
                          </button>
                          <button
                            type="button"
                            onMouseDown={(e) => e.preventDefault()}
                            onClick={() => { setStyleMenuOpen(false); applyStyleSegment('h2'); }}
                            className="tb-style-item"
                          >
                            <span className="tb-style-title" style={{ fontSize: '0.95rem', fontWeight: 600 }}>Heading 2</span>
                            <span className="tb-style-sample">Section</span>
                          </button>
                          <button
                            type="button"
                            onMouseDown={(e) => e.preventDefault()}
                            onClick={() => { setStyleMenuOpen(false); applyStyleSegment('quote'); }}
                            className="tb-style-item"
                          >
                            <span className="tb-style-title" style={{ fontStyle: 'italic' }}>Blockquote</span>
                            <span className="tb-style-sample">Quote</span>
                          </button>
                          <button
                            type="button"
                            onMouseDown={(e) => e.preventDefault()}
                            onClick={() => { setStyleMenuOpen(false); applyStyleSegment('wrap'); }}
                            className="tb-style-item"
                          >
                            <span className="tb-style-title" style={{ color: '#2563eb', fontWeight: 600 }}>Pill Wrap</span>
                            <span className="tb-style-sample">Badge</span>
                          </button>
                          <button
                            type="button"
                            onMouseDown={(e) => e.preventDefault()}
                            onClick={() => { setStyleMenuOpen(false); applyStyleSegment('code'); }}
                            className="tb-style-item"
                          >
                            <span className="tb-style-title" style={{ fontFamily: 'monospace' }}>Code Block</span>
                            <span className="tb-style-sample">Code</span>
                          </button>
                        </div>
                      )}
                    </div>

                    <button
                      type="button"
                      className={`tb-btn tb-btn-highlight ${isHighlightActive ? 'active' : ''}`}
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => applyStyleSegment('highlight')}
                      onMouseEnter={(e) => showTooltip('Highlight (Mark)', e)}
                      onMouseLeave={hideTooltip}
                      disabled={editingLocked}
                      aria-label="Highlight Text"
                    >
                      <Highlighter size={16} strokeWidth={1.9} />
                    </button>
                  </div>

                  <div className="tb-divider" aria-hidden="true" />

                  {/* Segment 3: Alignments (Left active with light-blue pill, Center, Right) */}
                  <div className="tb-group">
                    <button
                      type="button"
                      className={`tb-btn ${textAlign === 'left' ? 'active-align' : ''}`}
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => applyStyleSegment('alignLeft')}
                      onMouseEnter={(e) => showTooltip('Align Left', e)}
                      onMouseLeave={hideTooltip}
                      disabled={editingLocked}
                      aria-label="Align Left"
                    >
                      <AlignLeft size={16} strokeWidth={2} />
                    </button>

                    <button
                      type="button"
                      className={`tb-btn ${textAlign === 'center' ? 'active-align' : ''}`}
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => applyStyleSegment('alignCenter')}
                      onMouseEnter={(e) => showTooltip('Align Center', e)}
                      onMouseLeave={hideTooltip}
                      disabled={editingLocked}
                      aria-label="Align Center"
                    >
                      <AlignCenter size={16} strokeWidth={2} />
                    </button>

                    <button
                      type="button"
                      className={`tb-btn ${textAlign === 'right' ? 'active-align' : ''}`}
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => applyStyleSegment('alignRight')}
                      onMouseEnter={(e) => showTooltip('Align Right', e)}
                      onMouseLeave={hideTooltip}
                      disabled={editingLocked}
                      aria-label="Align Right"
                    >
                      <AlignRight size={16} strokeWidth={2} />
                    </button>
                  </div>

                  <div className="tb-divider" aria-hidden="true" />

                  {/* Segment 4: Lists (Bullet, Checklist, Numbered) */}
                  <div className="tb-group">
                    <button
                      type="button"
                      className="tb-btn"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => applyStyleSegment('bullet')}
                      onMouseEnter={(e) => showTooltip('Bulleted List', e)}
                      onMouseLeave={hideTooltip}
                      disabled={editingLocked}
                      aria-label="Bulleted List"
                    >
                      <List size={16} strokeWidth={1.9} />
                    </button>

                    <button
                      type="button"
                      className="tb-btn"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => applyStyleSegment('checklist')}
                      onMouseEnter={(e) => showTooltip('Checklist', e)}
                      onMouseLeave={hideTooltip}
                      disabled={editingLocked}
                      aria-label="Checklist"
                    >
                      <CheckSquare size={16} strokeWidth={1.9} />
                    </button>

                    <button
                      type="button"
                      className="tb-btn"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => applyStyleSegment('number')}
                      onMouseEnter={(e) => showTooltip('Numbered List', e)}
                      onMouseLeave={hideTooltip}
                      disabled={editingLocked}
                      aria-label="Numbered List"
                    >
                      <ListOrdered size={16} strokeWidth={1.9} />
                    </button>
                  </div>

                  <div className="tb-divider" aria-hidden="true" />

                  {/* Segment 5: Indentation (Outdent, Indent) */}
                  <div className="tb-group">
                    <button
                      type="button"
                      className="tb-btn"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => applyStyleSegment('outdent')}
                      onMouseEnter={(e) => showTooltip('Decrease Indent', e)}
                      onMouseLeave={hideTooltip}
                      disabled={editingLocked}
                      aria-label="Decrease Indent"
                    >
                      <Outdent size={16} strokeWidth={1.9} />
                    </button>

                    <button
                      type="button"
                      className="tb-btn"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => applyStyleSegment('indent')}
                      onMouseEnter={(e) => showTooltip('Increase Indent', e)}
                      onMouseLeave={hideTooltip}
                      disabled={editingLocked}
                      aria-label="Increase Indent"
                    >
                      <Indent size={16} strokeWidth={1.9} />
                    </button>
                  </div>
                </div>
              </div>

              {/* ── Document Sheet with Literary Editorial Typography ── */}
              <div className="doc-canvas-container">
                {preview ? (
                  <div
                    className={`document-page document-page--preview${wideDoc ? ' document-page--wide' : ''}`}
                    style={{ textAlign, '--doc-font-size': `${fontSize}px` }}
                    aria-label="Markdown preview"
                    dangerouslySetInnerHTML={{ __html: mdHtml }}
                  />
                ) : (
                  <div
                    className={`document-page${wideDoc ? ' document-page--wide' : ''}`}
                    style={{ textAlign, '--doc-font-size': `${fontSize}px` }}
                  >
                    <div
                      ref={textareaRef}
                      id="notes-editor-textarea"
                      className="editor-textarea editor-rich-canvas"
                      style={{ textAlign }}
                      contentEditable={!inTrash}
                      suppressContentEditableWarning
                      onInput={handleEditorInput}
                      onSelect={checkSelectionStyles}
                      onKeyUp={checkSelectionStyles}
                      onMouseUp={checkSelectionStyles}
                      onBlur={handleBlur}
                      data-placeholder={`“How can one find such comfort between the ink spaced margins- printed letters on mere paper?”\n\nYou can ask me, though there’s no response to be awaited. I find ethereal beauty in words, they express so much emotion and delicacy forming into an unforgettable experience.\n\nI flee from this harsh reality, and dunk my soul into written paragraphs and infinite worlds.\n\nThe knowledge, and the forever power reading holds - means nothing to a harebrained person.\n\nReading fills my shallow life with extravagant strokes of life and sonorous warmth.\n\nSo I answer back, “How can you not find comfort in them?”`}
                      spellCheck={spellCheck}
                      aria-label="Note body"
                      aria-multiline="true"
                      role="textbox"
                      autoFocus
                    />
                  </div>
                )}
                {/* Soft gradient fade inspired by the bottom of the image */}
                <div className="doc-bottom-fade" aria-hidden="true" />
              </div>
            </div>
          ) : (
            <div className="notes-editor-empty">
              <BookOpen size={30} strokeWidth={1.1} aria-hidden="true" />
              <p>{showTrash ? 'Select a trashed note.' : 'Select a note or start a new one.'}</p>
              {!showTrash && (
                <button type="button" className="notes-empty-btn" onClick={newNote}>
                  <Plus size={13} aria-hidden="true" /> New note
                </button>
              )}
            </div>
          )}

          {inTrash && (
            <div className="notes-trash-banner" role="alert">
              <Trash2 size={13} aria-hidden="true" /> This note is in the Trash — restore it to edit.
            </div>
          )}
        </main>
      </div>

      {/* ── Find / Replace bar ── */}
      {findOpen && (
        <div className="nw-find-bar" role="search" aria-label="Find and replace">
          <div className="nw-find-row">
            <Search size={13} className="nw-find-icon" aria-hidden="true" />
            <input
              ref={findInputRef}
              type="text"
              className="nw-find-input"
              placeholder="Find…"
              value={findQuery}
              onChange={e => { setFindQuery(e.target.value); setFindMatchIdx(0) }}
              aria-label="Find text"
              onKeyDown={e => {
                if (e.key === 'Enter') { e.preventDefault(); findNext(e.shiftKey ? -1 : 1) }
                if (e.key === 'Escape') closeFind()
              }}
            />
            <span className="nw-find-count" aria-live="polite">
              {findQuery ? (findMatchCount === 0 ? 'No matches' : `${findActiveIdx + 1} / ${findMatchCount}`) : ''}
            </span>
            <button type="button" className="nw-find-nav" onClick={() => findNext(-1)} disabled={findMatchCount === 0} title="Previous (Shift+Enter)" aria-label="Previous match">↑</button>
            <button type="button" className="nw-find-nav" onClick={() => findNext(1)}  disabled={findMatchCount === 0} title="Next (Enter)" aria-label="Next match">↓</button>
            <button
              type="button"
              className={`nw-find-case${findCase ? ' active' : ''}`}
              onClick={() => setFindCase(v => !v)}
              title="Match case"
              aria-pressed={findCase}
            >Aa</button>
          </div>
          <div className="nw-find-row">
            <Replace size={13} className="nw-find-icon" aria-hidden="true" />
            <input
              type="text"
              className="nw-find-input"
              placeholder="Replace with…"
              value={replaceQuery}
              onChange={e => setReplaceQuery(e.target.value)}
              aria-label="Replace with"
              onKeyDown={e => { if (e.key === 'Escape') closeFind() }}
            />
            <button type="button" className="nw-find-replace-btn" onClick={replaceOne} disabled={findMatchCount === 0 || !findQuery}>Replace</button>
            <button type="button" className="nw-find-replace-btn" onClick={replaceAll} disabled={findMatchCount === 0 || !findQuery}>Replace All</button>
          </div>
          <button type="button" className="nw-find-close" onClick={closeFind} aria-label="Close find bar"><X size={13} /></button>
        </div>
      )}

      {/* ── Status bar ── */}
      <footer className={`status-bar${statusBar ? '' : ' status-bar--hidden'}`} aria-label="Document status">
        <span className="status-item">Words: {wordCount}</span>
        <span className="status-item">Characters: {body.length}</span>
        <span className="status-item status-item--hide-sm">Reading: {readingMinutes} min</span>
        <span className="status-bar-spacer" />
        {activeNote && (
          <span className="status-item status-item--hide-sm">
            <Clock size={11} aria-hidden="true" /> {fmtRelative(activeNote.updatedAt || activeNote.updated_at)}
          </span>
        )}
        <SaveIndicator state={saveState} />
      </footer>

      {dictating && (
        <div className="nw-dictation-pill" role="status" aria-live="polite">
          <span className="nw-dot" aria-hidden="true" />
          Listening — speak to transcribe
          <button type="button" onClick={stopDictation}>Stop</button>
        </div>
      )}

      {toast && (
        <div className="notes-toast" role="status" aria-live="polite" aria-atomic="true">
          <span>{toast.msg}</span>
          {toast.action && (
            <button type="button" className="notes-toast-undo" onClick={() => { toast.action(); setToast(null) }}>Undo</button>
          )}
          <button type="button" className="notes-toast-close" onClick={() => setToast(null)} aria-label="Dismiss"><X size={11} aria-hidden="true" /></button>
        </div>
      )}
    </div>
  )
}

// ── NoteCard ──────────────────────────────────────────────────────────────────
function NoteCard({ note, active, showTrash, onOpen, onPin, onTrash, onRestore, onPermDelete }) {
  return (
    <div
      className={`note-card${active ? ' note-card--active' : ''}${note.pinned ? ' note-card--pinned' : ''}`}
      role="listitem"
      aria-current={active ? 'true' : undefined}
    >
      <button type="button" className="note-card-body" onClick={onOpen}>
        <span className="note-card-top">
          {note.pinned && <Pin size={10} className="note-pin-icon" aria-label="Pinned" />}
          <span className="note-card-title">{deriveTitle(note.body || '')}</span>
        </span>
        {note.snippet && <span className="note-card-snippet">{note.snippet}</span>}
        <span className="note-card-time">{fmtRelative(note.updatedAt || note.updated_at)}</span>
      </button>
      <div className="note-card-actions">
        {showTrash ? (
          <>
            <button type="button" onClick={onRestore} aria-label="Restore note" title="Restore" className="note-action-btn"><RotateCcw size={12} aria-hidden="true" /></button>
            <button type="button" onClick={onPermDelete} aria-label="Delete permanently" title="Delete forever" className="note-action-btn note-action-btn--danger"><Trash2 size={12} aria-hidden="true" /></button>
          </>
        ) : (
          <>
            <button type="button" onClick={onPin} aria-label={note.pinned ? 'Unpin' : 'Pin note'} title={note.pinned ? 'Unpin' : 'Pin'} className={`note-action-btn${note.pinned ? ' note-action-btn--active' : ''}`}><Pin size={12} aria-hidden="true" /></button>
            <button type="button" onClick={onTrash} aria-label="Move to trash" title="Trash" className="note-action-btn"><Trash2 size={12} aria-hidden="true" /></button>
          </>
        )}
      </div>
    </div>
  )
}

// ── SaveIndicator ─────────────────────────────────────────────────────────────
function SaveIndicator({ state }) {
  const label = state === 'saving' ? 'Saving…' : state === 'error' ? 'Not saved, retrying' : 'Saved'
  const Icon = state === 'error' ? AlertTriangle : state === 'saving' ? RefreshCw : CheckCircle
  return (
    <span className={`notes-save-indicator notes-save-indicator--${state}`} aria-live="polite" aria-atomic="true">
      <Icon size={11} aria-hidden="true" className={state === 'saving' ? 'spin' : ''} />
      {label}
    </span>
  )
}
