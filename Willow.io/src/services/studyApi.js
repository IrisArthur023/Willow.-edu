import { apiFetch, authHeaders } from './api'

const API_BASE = import.meta.env.VITE_STUDY_API_URL || 'http://localhost:5000/api/study'
const ED_RESEARCH_API = import.meta.env.VITE_ED_RESEARCH_API_URL || '/ed-api'
// Keep every service request on the authenticated session.
const fetch = apiFetch

function getHeaders(userId) {
  return { 'Content-Type': 'application/json', ...authHeaders(userId) }
}

// Fallback localStorage keys for resilience
function getLocalKey(userId, name) {
  return `willow_${userId || 'guest'}_${name}`
}

function readLocalList(userId, name) {
  try {
    const raw = localStorage.getItem(getLocalKey(userId, name))
    return raw ? JSON.parse(raw) : []
  } catch {
    return []
  }
}

function writeLocalList(userId, name, items) {
  localStorage.setItem(getLocalKey(userId, name), JSON.stringify(items))
}

const TITLE_MARKERS = /^(\*\*|__|\*|_|~~|`)+|(\*\*|__|\*|_|~~|`)+$/g
function noteTitleFromBody(body = '') {
  for (const line of String(body || '').split(/\r?\n/)) {
    const title = line.trim()
      .replace(/^#+\s*/, '')
      .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
      .replace(TITLE_MARKERS, '')
      .trim()
    if (title) return title
  }
  return 'Untitled'
}

export const studyApi = {
  // Student calendar and task data. Local copies keep the core planner usable offline.
  async getEvents(userId) {
    try {
      const res = await fetch(`${API_BASE}/events`, { headers: getHeaders(userId) })
      if (res.ok) {
        const data = await res.json()
        writeLocalList(userId, 'events', data.events || [])
        return data.events || []
      }
    } catch (_) {}
    return readLocalList(userId, 'events')
  },

  async createEvent(userId, eventData = {}) {
    try {
      const res = await fetch(`${API_BASE}/events`, { method: 'POST', headers: getHeaders(userId), body: JSON.stringify(eventData) })
      const data = await res.json().catch(() => ({}))
      if (res.ok) {
        const events = readLocalList(userId, 'events').filter(item => item.id !== data.event.id)
        writeLocalList(userId, 'events', [...events, data.event].sort((a, b) => a.start.localeCompare(b.start)))
        return data.event
      }
      if (res.status < 500) throw new Error(data.message || 'Unable to create calendar event.')
    } catch (error) {
      if (error.message && !/fetch|network/i.test(error.message)) throw error
    }
    const now = new Date().toISOString()
    const event = { ...eventData, id: `evt_${Date.now()}`, userId, type: eventData.type || 'class', source: eventData.source || 'manual', createdAt: now, updatedAt: now }
    const events = readLocalList(userId, 'events').filter(item => item.id !== event.id)
    writeLocalList(userId, 'events', [...events, event].sort((a, b) => String(a.start).localeCompare(String(b.start))))
    return event
  },

  async updateEvent(userId, id, patch = {}) {
    try {
      const res = await fetch(`${API_BASE}/events/${encodeURIComponent(id)}`, { method: 'PATCH', headers: getHeaders(userId), body: JSON.stringify(patch) })
      const data = await res.json().catch(() => ({}))
      if (res.ok) {
        const updated = data.event
        writeLocalList(userId, 'events', readLocalList(userId, 'events').map(item => item.id === id ? updated : item).sort((a, b) => a.start.localeCompare(b.start)))
        return updated
      }
      if (res.status < 500) throw new Error(data.message || 'Unable to update calendar event.')
    } catch (error) {
      if (error.message && !/fetch|network/i.test(error.message)) throw error
    }
    const events = readLocalList(userId, 'events')
    const updated = events.find(item => item.id === id)
    if (!updated) throw new Error('Calendar event not found.')
    Object.assign(updated, patch, { updatedAt: new Date().toISOString() })
    writeLocalList(userId, 'events', events.sort((a, b) => a.start.localeCompare(b.start)))
    return updated
  },

  async deleteEvent(userId, id) {
    try {
      const res = await fetch(`${API_BASE}/events/${encodeURIComponent(id)}`, { method: 'DELETE', headers: getHeaders(userId) })
      if (!res.ok && res.status < 500) {
        const data = await res.json().catch(() => ({}))
        throw new Error(data.message || 'Unable to delete calendar event.')
      }
    } catch (error) {
      if (error.message && !/fetch|network/i.test(error.message)) throw error
    }
    writeLocalList(userId, 'events', readLocalList(userId, 'events').filter(item => item.id !== id))
    const tasks = readLocalList(userId, 'tasks').map(task => task.eventId === id ? { ...task, eventId: null } : task)
    writeLocalList(userId, 'tasks', tasks)
  },

  async getTasks(userId) {
    try {
      const res = await fetch(`${API_BASE}/tasks`, { headers: getHeaders(userId) })
      if (res.ok) {
        const data = await res.json()
        writeLocalList(userId, 'tasks', data.tasks || [])
        return data.tasks || []
      }
    } catch (_) {}
    return readLocalList(userId, 'tasks')
  },

  async createTask(userId, taskData = {}) {
    try {
      const res = await fetch(`${API_BASE}/tasks`, { method: 'POST', headers: getHeaders(userId), body: JSON.stringify(taskData) })
      const data = await res.json().catch(() => ({}))
      if (res.ok) {
        const tasks = readLocalList(userId, 'tasks').filter(item => item.id !== data.task.id)
        writeLocalList(userId, 'tasks', [...tasks, data.task].sort((a, b) => (a.dueAt || '').localeCompare(b.dueAt || '')))
        return data.task
      }
      if (res.status < 500) throw new Error(data.message || 'Unable to create task.')
    } catch (error) {
      if (error.message && !/fetch|network/i.test(error.message)) throw error
    }
    const now = new Date().toISOString()
    const isDone = taskData.status === 'done'
    const completedAt = taskData.completedAt || (isDone ? now : null)
    const overdueAt = taskData.overdueAt || (completedAt ? new Date(new Date(completedAt).getTime() + 24 * 60 * 60 * 1000).toISOString() : null)
    const task = {
      ...taskData,
      id: `task_${Date.now()}`,
      userId,
      priority: taskData.priority || 'medium',
      status: taskData.status || 'not_started',
      subtasks: taskData.subtasks || [],
      createdAt: now,
      updatedAt: now,
      completedAt,
      overdueAt,
    }
    const tasks = readLocalList(userId, 'tasks').filter(item => item.id !== task.id)
    writeLocalList(userId, 'tasks', [...tasks, task].sort((a, b) => (a.dueAt || '').localeCompare(b.dueAt || '')))
    return task
  },

  async updateTask(userId, id, patch = {}) {
    if (patch.status === 'done' && !patch.completedAt) {
      const now = new Date().toISOString()
      patch.completedAt = now
      patch.overdueAt = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString()
    } else if (patch.status && patch.status !== 'done') {
      patch.completedAt = null
      patch.overdueAt = null
    }

    try {
      const res = await fetch(`${API_BASE}/tasks/${encodeURIComponent(id)}`, { method: 'PATCH', headers: getHeaders(userId), body: JSON.stringify(patch) })
      const data = await res.json().catch(() => ({}))
      if (res.ok) {
        const updated = data.task
        writeLocalList(userId, 'tasks', readLocalList(userId, 'tasks').map(item => item.id === id ? updated : item).sort((a, b) => (a.dueAt || '').localeCompare(b.dueAt || '')))
        return updated
      }
      if (res.status < 500) throw new Error(data.message || 'Unable to update task.')
    } catch (error) {
      if (error.message && !/fetch|network/i.test(error.message)) throw error
    }
    const tasks = readLocalList(userId, 'tasks')
    const updated = tasks.find(item => item.id === id)
    if (!updated) throw new Error('Task not found.')
    Object.assign(updated, patch, { updatedAt: new Date().toISOString() })
    writeLocalList(userId, 'tasks', tasks.sort((a, b) => (a.dueAt || '').localeCompare(b.dueAt || '')))
    return updated
  },

  async deleteTask(userId, id) {
    try {
      const res = await fetch(`${API_BASE}/tasks/${encodeURIComponent(id)}`, { method: 'DELETE', headers: getHeaders(userId) })
      if (!res.ok && res.status < 500) {
        const data = await res.json().catch(() => ({}))
        throw new Error(data.message || 'Unable to delete task.')
      }
    } catch (error) {
      if (error.message && !/fetch|network/i.test(error.message)) throw error
    }
    writeLocalList(userId, 'tasks', readLocalList(userId, 'tasks').filter(item => item.id !== id))
  },

  async researchTopic(topic) {
    const storageKey = 'willow_ed_install_id'
    let installId = localStorage.getItem(storageKey)
    if (!installId) {
      installId = globalThis.crypto?.randomUUID?.() || `willow-${Date.now()}-${Math.random().toString(36).slice(2)}`
      localStorage.setItem(storageKey, installId)
    }

    let res
    try {
      res = await globalThis.fetch(`${ED_RESEARCH_API}/research`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Install-Id': installId },
        body: JSON.stringify({ topic }),
      })
    } catch {
      throw new Error('Could not reach the research service. Check that Ed backend is running.')
    }
    const data = await res.json().catch(() => ({}))
    if (!res.ok) throw new Error(data.error || data.detail || 'Research failed. Please try again.')
    return data
  },

  // Helper to derive title and snippet locally when offline
  deriveTitleAndSnippet(body = '') {
    const lines = String(body || '').split(/\r?\n/)
    let title = 'Untitled'
    let titleIdx = -1
    for (let i = 0; i < lines.length; i++) {
      const raw = lines[i].trim()
      if (raw.length > 0) {
        title = noteTitleFromBody(raw)
        titleIdx = i
        break
      }
    }
    let snippet = ''
    if (titleIdx !== -1 && titleIdx < lines.length - 1) {
      snippet = lines.slice(titleIdx + 1).map(l => l.trim()).filter(Boolean).join(' ').slice(0, 160)
    }
    return { title, snippet }
  },

  async getNotes(userId, params = {}) {
    const uid = typeof userId === 'string' ? userId : (auth?.currentUser?.uid || '')
    const opts = typeof userId === 'object' && userId !== null ? userId : params
    const query = new URLSearchParams()
    if (opts.courseId || opts.course_id) query.set('course_id', opts.courseId || opts.course_id)
    if (opts.q) query.set('q', opts.q)
    if (opts.trash) query.set('trash', 'true')
    const qs = query.toString() ? `?${query.toString()}` : ''

    try {
      const res = await apiFetch(`${API_BASE}/notes${qs}`, { headers: getHeaders(uid) })
      if (res.ok) {
        const data = await res.json()
        if (!opts.trash && !opts.courseId && !opts.q) {
          writeLocalList(uid, 'notes', data.notes || [])
        }
        return data.notes || []
      }
    } catch (_) {}

    // Offline fallback
    const all = readLocalList(uid, 'notes')
    const isTrash = Boolean(opts.trash)
    return all
      .filter(n => {
        const isDeleted = Boolean(n.deletedAt || n.deleted_at)
        if (isTrash ? !isDeleted : isDeleted) return false
        const cId = opts.courseId || opts.course_id
        if (cId && n.courseId !== cId && n.course_id !== cId) return false
        if (opts.q && typeof opts.q === 'string' && opts.q.trim()) {
          const qText = opts.q.toLowerCase().trim()
          if (!(n.body || '').toLowerCase().includes(qText)) return false
        }
        return true
      })
      .map(n => {
        const { title, snippet } = this.deriveTitleAndSnippet(n.body)
        return { ...n, title, snippet }
      })
      .sort((a, b) => {
        const aPinned = a.pinned ? 1 : 0
        const bPinned = b.pinned ? 1 : 0
        if (aPinned !== bPinned) return bPinned - aPinned
        return (b.updatedAt || b.updated_at || '').localeCompare(a.updatedAt || a.updated_at || '')
      })
  },

  async getNote(userId, id) {
    const uid = typeof userId === 'string' ? userId : (auth?.currentUser?.uid || '')
    const noteId = typeof userId === 'string' ? id : userId
    try {
      const res = await apiFetch(`${API_BASE}/notes/${encodeURIComponent(noteId)}`, { headers: getHeaders(uid) })
      if (res.ok) {
        const data = await res.json()
        return data.note
      }
    } catch (_) {}
    const list = readLocalList(uid, 'notes')
    const found = list.find(n => n.id === noteId)
    if (!found) return null
    const { title, snippet } = this.deriveTitleAndSnippet(found.body)
    return { ...found, title, snippet }
  },

  async createNote(userId, noteData = {}) {
    const uid = typeof userId === 'string' ? userId : (auth?.currentUser?.uid || '')
    const payload = typeof userId === 'object' && userId !== null ? userId : noteData
    try {
      const res = await apiFetch(`${API_BASE}/notes`, {
        method: 'POST',
        headers: getHeaders(uid),
        body: JSON.stringify(payload),
      })
      if (res.ok) {
        const data = await res.json()
        const local = readLocalList(uid, 'notes').filter(n => n.id !== data.note.id)
        writeLocalList(uid, 'notes', [data.note, ...local])
        return data.note
      }
      if (res.status === 404) {
        throw new Error('Course or session not found or does not belong to your account.')
      }
    } catch (err) {
      if (err.message && !/fetch|network/i.test(err.message)) throw err
    }
    const now = new Date().toISOString()
    const { title, snippet } = this.deriveTitleAndSnippet(payload.body || '')
    const fallbackNote = {
      id: `note_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
      userId: uid,
      courseId: payload.courseId || payload.course_id || null,
      course_id: payload.courseId || payload.course_id || null,
      sessionId: payload.sessionId || payload.session_id || null,
      session_id: payload.sessionId || payload.session_id || null,
      body: String(payload.body || ''),
      pinned: Boolean(payload.pinned),
      createdAt: now,
      created_at: now,
      updatedAt: now,
      updated_at: now,
      deletedAt: null,
      deleted_at: null,
      title,
      snippet,
    }
    const local = readLocalList(uid, 'notes').filter(n => n.id !== fallbackNote.id)
    writeLocalList(uid, 'notes', [fallbackNote, ...local])
    return fallbackNote
  },

  async updateNote(userId, id, patch = {}) {
    const uid = typeof userId === 'string' ? userId : (auth?.currentUser?.uid || '')
    const noteId = typeof userId === 'string' ? id : userId
    const payload = typeof userId === 'string' ? patch : id
    try {
      const res = await apiFetch(`${API_BASE}/notes/${encodeURIComponent(noteId)}`, {
        method: 'PATCH',
        headers: getHeaders(uid),
        body: JSON.stringify(payload),
      })
      if (res.ok) {
        const data = await res.json()
        const local = readLocalList(uid, 'notes').map(n => n.id === noteId ? data.note : n)
        writeLocalList(uid, 'notes', local)
        return data.note
      }
      if (res.status === 404) {
        throw new Error('Note, course, or session not found.')
      }
    } catch (err) {
      if (err.message && !/fetch|network/i.test(err.message)) throw err
    }
    const local = readLocalList(uid, 'notes')
    const item = local.find(n => n.id === noteId)
    if (!item) throw new Error('Note not found.')
    Object.assign(item, payload, { updatedAt: new Date().toISOString(), updated_at: new Date().toISOString() })
    const { title, snippet } = this.deriveTitleAndSnippet(item.body || '')
    item.title = title
    item.snippet = snippet
    writeLocalList(uid, 'notes', local)
    return item
  },

  async deleteNote(userId, id) {
    const uid = typeof userId === 'string' ? userId : (auth?.currentUser?.uid || '')
    const noteId = typeof userId === 'string' ? id : userId
    try {
      const res = await apiFetch(`${API_BASE}/notes/${encodeURIComponent(noteId)}`, {
        method: 'DELETE',
        headers: getHeaders(uid),
      })
      if (!res.ok && res.status < 500) throw new Error('Unable to soft delete note.')
    } catch (err) {
      if (err.message && !/fetch|network/i.test(err.message)) throw err
    }
    const local = readLocalList(uid, 'notes')
    const item = local.find(n => n.id === noteId)
    if (item) {
      item.deletedAt = new Date().toISOString()
      item.deleted_at = item.deletedAt
      writeLocalList(uid, 'notes', local)
    }
  },

  async restoreNote(userId, id) {
    const uid = typeof userId === 'string' ? userId : (auth?.currentUser?.uid || '')
    const noteId = typeof userId === 'string' ? id : userId
    try {
      const res = await apiFetch(`${API_BASE}/notes/${encodeURIComponent(noteId)}/restore`, {
        method: 'POST',
        headers: getHeaders(uid),
      })
      if (res.ok) {
        const data = await res.json()
        const local = readLocalList(uid, 'notes').map(n => n.id === noteId ? data.note : n)
        writeLocalList(uid, 'notes', local)
        return data.note
      }
    } catch (err) {
      if (err.message && !/fetch|network/i.test(err.message)) throw err
    }
    const local = readLocalList(uid, 'notes')
    const item = local.find(n => n.id === noteId)
    if (item) {
      item.deletedAt = null
      item.deleted_at = null
      writeLocalList(uid, 'notes', local)
      return item
    }
  },

  async permanentDeleteNote(userId, id) {
    const uid = typeof userId === 'string' ? userId : (auth?.currentUser?.uid || '')
    const noteId = typeof userId === 'string' ? id : userId
    try {
      const res = await apiFetch(`${API_BASE}/notes/${encodeURIComponent(noteId)}/permanent`, {
        method: 'DELETE',
        headers: getHeaders(uid),
      })
      if (!res.ok && res.status < 500) throw new Error('Unable to delete note permanently.')
    } catch (err) {
      if (err.message && !/fetch|network/i.test(err.message)) throw err
    }
    const local = readLocalList(uid, 'notes').filter(n => n.id !== noteId)
    writeLocalList(uid, 'notes', local)
  },

  async getResearchHistory() {
    const res = await apiFetch(`${API_BASE}/research`, { headers: getHeaders() })
    const data = await res.json()
    if (!res.ok) throw new Error(data.message || 'Unable to load research history.')
    return data.history || []
  },

  async saveResearch(item) {
    const res = await apiFetch(`${API_BASE}/research`, {
      method: 'POST', headers: getHeaders(), body: JSON.stringify(item),
    })
    const data = await res.json()
    if (!res.ok) throw new Error(data.message || 'Unable to save research.')
    return data.item
  },

  // ── ONBOARDING & STUDY PLAN ──
  async getStudyPlan(userId) {
    try {
      const res = await fetch(`${API_BASE}/plan`, { headers: getHeaders(userId) })
      if (res.ok) {
        const data = await res.json()
        if (data.plan) {
          localStorage.setItem(getLocalKey(userId, 'plan'), JSON.stringify(data.plan))
          return data.plan
        }
      }
    } catch (_) {}
    const raw = localStorage.getItem(getLocalKey(userId, 'plan'))
    return raw ? JSON.parse(raw) : null
  },

  async saveStudyPlan(userId, planData) {
    try {
      const res = await fetch(`${API_BASE}/plan`, {
        method: 'POST',
        headers: getHeaders(userId),
        body: JSON.stringify(planData)
      })
      if (res.ok) {
        const data = await res.json()
        localStorage.setItem(getLocalKey(userId, 'plan'), JSON.stringify(data.plan))
        return data.plan
      }
    } catch (_) {}
    // Offline / fallback save
    const current = (await this.getStudyPlan(userId)) || {}
    const updated = {
      ...current,
      ...planData,
      userId,
      onboardingCompleted: true,
      updatedAt: new Date().toISOString()
    }
    localStorage.setItem(getLocalKey(userId, 'plan'), JSON.stringify(updated))
    return updated
  },

  // ── PERSONAL DETAILS ──
  async getPersonalDetails(userId) {
    try {
      const res = await fetch(`${API_BASE}/personal-details`, { headers: getHeaders(userId) })
      if (res.ok) {
        const data = await res.json()
        if (data.details) {
          localStorage.setItem(getLocalKey(userId, 'personal_details'), JSON.stringify(data.details))
          return data.details
        }
      }
    } catch (_) {}
    const raw = localStorage.getItem(getLocalKey(userId, 'personal_details'))
    return raw ? JSON.parse(raw) : null
  },

  async savePersonalDetails(userId, details = {}) {
    try {
      const res = await fetch(`${API_BASE}/personal-details`, {
        method: 'POST',
        headers: getHeaders(userId),
        body: JSON.stringify(details)
      })
      if (res.ok) {
        const data = await res.json()
        const saved = data.details || { ...details, userId }
        localStorage.setItem(getLocalKey(userId, 'personal_details'), JSON.stringify(saved))
        return saved
      }
    } catch (_) {}
    const saved = { ...details, userId, updatedAt: new Date().toISOString() }
    localStorage.setItem(getLocalKey(userId, 'personal_details'), JSON.stringify(saved))
    return saved
  },

  // ── DOCUMENTS ──
  async getDocuments(userId) {
    try {
      const res = await fetch(`${API_BASE}/documents`, { headers: getHeaders(userId) })
      if (res.ok) {
        const data = await res.json()
        writeLocalList(userId, 'documents', data.documents || [])
        return data.documents || []
      }
    } catch (_) {}
    return readLocalList(userId, 'documents')
  },

  async addDocument(userId, docData = {}) {
    try {
      const res = await fetch(`${API_BASE}/documents`, {
        method: 'POST',
        headers: getHeaders(userId),
        body: JSON.stringify(docData)
      })
      if (res.ok) {
        const data = await res.json()
        const docs = readLocalList(userId, 'documents').filter(d => d.id !== data.document.id)
        writeLocalList(userId, 'documents', [data.document, ...docs])
        return data.document
      }
    } catch (_) {}
    const doc = {
      id: `doc_${Date.now()}`,
      userId,
      name: docData.name || docData.fileName || 'Untitled',
      fileName: docData.fileName || docData.name || '',
      fileType: docData.fileType || '',
      fileSize: docData.fileSize || 0,
      createdAt: new Date().toISOString()
    }
    const docs = readLocalList(userId, 'documents').filter(d => d.id !== doc.id)
    writeLocalList(userId, 'documents', [doc, ...docs])
    return doc
  },

  async deleteDocument(userId, id) {
    try {
      await fetch(`${API_BASE}/documents/${encodeURIComponent(id)}`, {
        method: 'DELETE',
        headers: getHeaders(userId)
      })
    } catch (_) {}
    writeLocalList(userId, 'documents', readLocalList(userId, 'documents').filter(d => d.id !== id))
  },

  // ── BUDGET ──
  async getBudget(userId) {
    try {
      const res = await fetch(`${API_BASE}/budget`, { headers: getHeaders(userId) })
      if (res.ok) {
        const data = await res.json()
        return data.budget
      }
    } catch (_) {}
    const raw = localStorage.getItem(getLocalKey(userId, 'budget'))
    return raw ? JSON.parse(raw) : { monthlyAmountMinor: 0, currency: 'USD' }
  },

  async saveBudget(userId, { monthlyAmountMinor, currency }) {
    try {
      const res = await fetch(`${API_BASE}/budget`, {
        method: 'POST',
        headers: getHeaders(userId),
        body: JSON.stringify({ monthlyAmountMinor, currency })
      })
      if (res.ok) {
        const data = await res.json()
        localStorage.setItem(getLocalKey(userId, 'budget'), JSON.stringify(data.budget))
        return data.budget
      }
    } catch (_) {}
    const updated = {
      userId,
      monthlyAmountMinor: Number(monthlyAmountMinor) || 0,
      currency: currency || 'USD',
      updatedAt: new Date().toISOString()
    }
    localStorage.setItem(getLocalKey(userId, 'budget'), JSON.stringify(updated))
    return updated
  },

  // ── 3. TIME TRACKING ──
  async getSessions(userId) {
    try {
      const res = await fetch(`${API_BASE}/sessions`, { headers: getHeaders(userId) })
      if (res.ok) {
        const data = await res.json()
        localStorage.setItem(getLocalKey(userId, 'sessions'), JSON.stringify(data.sessions))
        return data.sessions
      }
    } catch (_) {}
    const raw = localStorage.getItem(getLocalKey(userId, 'sessions'))
    return raw ? JSON.parse(raw) : []
  },

  async addSession(userId, { startedAt, minutes, subject, source = 'manual' }) {
    try {
      const res = await fetch(`${API_BASE}/sessions`, {
        method: 'POST',
        headers: getHeaders(userId),
        body: JSON.stringify({ startedAt, minutes, subject, source })
      })
      if (res.ok) {
        const data = await res.json()
        const current = await this.getSessions(userId)
        localStorage.setItem(getLocalKey(userId, 'sessions'), JSON.stringify([data.session, ...current]))
        return data.session
      }
    } catch (_) {}
    const current = await this.getSessions(userId)
    const newSession = {
      id: `sess_${Date.now()}`,
      userId,
      startedAt: startedAt ? new Date(startedAt).toISOString() : new Date().toISOString(),
      minutes: Math.max(1, Math.round(Number(minutes) || 1)),
      subject: (subject || 'General Study').trim(),
      source,
      createdAt: new Date().toISOString()
    }
    localStorage.setItem(getLocalKey(userId, 'sessions'), JSON.stringify([newSession, ...current]))
    return newSession
  },

  async deleteSession(userId, id) {
    try {
      await fetch(`${API_BASE}/sessions/${id}`, {
        method: 'DELETE',
        headers: getHeaders(userId)
      })
    } catch (_) {}
    const current = await this.getSessions(userId)
    const filtered = current.filter(s => s.id !== id)
    localStorage.setItem(getLocalKey(userId, 'sessions'), JSON.stringify(filtered))
  },

  // ── 4. MONEY TRACKING ──
  async getExpenses(userId) {
    try {
      const res = await fetch(`${API_BASE}/expenses`, { headers: getHeaders(userId) })
      if (res.ok) {
        const data = await res.json()
        localStorage.setItem(getLocalKey(userId, 'expenses'), JSON.stringify(data.expenses))
        return data.expenses
      }
    } catch (_) {}
    const raw = localStorage.getItem(getLocalKey(userId, 'expenses'))
    return raw ? JSON.parse(raw) : []
  },

  async addExpense(userId, { amountMinor, currency, category, spentOn, note }) {
    try {
      const res = await fetch(`${API_BASE}/expenses`, {
        method: 'POST',
        headers: getHeaders(userId),
        body: JSON.stringify({ amountMinor, currency, category, spentOn, note })
      })
      if (res.ok) {
        const data = await res.json()
        const current = await this.getExpenses(userId)
        localStorage.setItem(getLocalKey(userId, 'expenses'), JSON.stringify([data.expense, ...current]))
        return data.expense
      }
    } catch (_) {}
    const current = await this.getExpenses(userId)
    const newExpense = {
      id: `exp_${Date.now()}`,
      userId,
      amountMinor: Math.max(0, Math.round(Number(amountMinor) || 0)),
      currency: (currency || 'USD').toUpperCase(),
      category: category || 'other',
      spentOn: spentOn || new Date().toISOString().split('T')[0],
      note: (note || '').trim(),
      createdAt: new Date().toISOString()
    }
    localStorage.setItem(getLocalKey(userId, 'expenses'), JSON.stringify([newExpense, ...current]))
    return newExpense
  },

  async deleteExpense(userId, id) {
    try {
      await fetch(`${API_BASE}/expenses/${id}`, {
        method: 'DELETE',
        headers: getHeaders(userId)
      })
    } catch (_) {}
    const current = await this.getExpenses(userId)
    const filtered = current.filter(e => e.id !== id)
    localStorage.setItem(getLocalKey(userId, 'expenses'), JSON.stringify(filtered))
  },

  // ── 5. WEEKLY SUMMARY ──
  async getWeeklySummary(userId) {
    try {
      const res = await fetch(`${API_BASE}/summary/week`, { headers: getHeaders(userId) })
      if (res.ok) {
        const data = await res.json()
        return data.summary
      }
    } catch (_) {}
    // Calculate locally if server unavailable
    const plan = (await this.getStudyPlan(userId)) || {}
    const budget = (await this.getBudget(userId)) || { monthlyAmountMinor: 0, currency: 'USD' }
    const sessions = await this.getSessions(userId)
    const expenses = await this.getExpenses(userId)

    const now = new Date()
    const todayUtc = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()))
    const weekStart = new Date(todayUtc)
    weekStart.setUTCDate(todayUtc.getUTCDate() - ((todayUtc.getUTCDay() + 6) % 7))
    const weekEnd = new Date(weekStart)
    weekEnd.setUTCDate(weekStart.getUTCDate() + 7)
    const weekSessions = sessions.filter(s => {
      const startedAt = new Date(s.startedAt)
      return startedAt >= weekStart && startedAt < weekEnd
    })
    const hoursByDate = new Map()
    weekSessions.forEach((session) => {
      const date = new Date(session.startedAt).toISOString().slice(0, 10)
      hoursByDate.set(date, (hoursByDate.get(date) || 0) + (Number(session.minutes) || 0) / 60)
    })
    const dailyHours = Array.from({ length: 7 }, (_, index) => {
      const date = new Date(weekStart)
      date.setUTCDate(weekStart.getUTCDate() + index)
      const key = date.toISOString().slice(0, 10)
      return { date: key, hours: Number((hoursByDate.get(key) || 0).toFixed(2)) }
    })
    const totalMinutes = weekSessions.reduce((acc, s) => acc + (s.minutes || 0), 0)
    const studiedHours = Number((totalMinutes / 60).toFixed(1))
    const plannedHours = Number(plan.availability?.weeklyHoursGoal || 10)

    const currentMonth = now.toISOString().slice(0, 7)
    const monthExpenses = expenses.filter(e => (e.spentOn || '').startsWith(currentMonth))
    const spendByDate = new Map()
    monthExpenses.forEach((expense) => {
      const date = expense.spentOn
      spendByDate.set(date, (spendByDate.get(date) || 0) + (Number(expense.amountMinor) || 0))
    })
    const daysInMonth = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 0)).getUTCDate()
    const dailySpendMinor = Array.from({ length: daysInMonth }, (_, index) => {
      const date = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), index + 1)).toISOString().slice(0, 10)
      return { date, minor: spendByDate.get(date) || 0 }
    })
    const totalSpentMinor = monthExpenses.reduce((acc, e) => acc + (e.amountMinor || 0), 0)
    const monthlyBudgetMinor = budget.monthlyAmountMinor || 0
    const currency = budget.currency || 'USD'

    const monthSessions = sessions.filter(s => (s.startedAt || '').startsWith(currentMonth))
    const monthHours = monthSessions.reduce((acc, s) => acc + (s.minutes || 0), 0) / 60
    const costPerHourMinor = monthHours > 0 ? Math.round(totalSpentMinor / monthHours) : 0

    const spendPct = monthlyBudgetMinor > 0 ? Math.round((totalSpentMinor / monthlyBudgetMinor) * 100) : 0
    let budgetNotice = null
    if (monthlyBudgetMinor > 0 && spendPct >= 80) {
      const budgetMajor = (monthlyBudgetMinor / 100).toFixed(2)
      const spentMajor = (totalSpentMinor / 100).toFixed(2)
      if (spendPct >= 100) {
        budgetNotice = `You've reached your ${currency} ${budgetMajor} monthly study budget. Take a gentle breath—we can adjust and prioritize remaining study resources whenever you are ready.`
      } else {
        budgetNotice = `You've utilized ${spendPct}% of your ${currency} ${budgetMajor} monthly study allowance (${currency} ${spentMajor} spent). Grove will keep tracking quietly with you.`
      }
    }

    return {
      plannedHours,
      studiedHours,
      dailyHours,
      dailySpendMinor,
      progressPercent: Math.min(100, plannedHours > 0 ? Math.round((studiedHours / plannedHours) * 100) : 0),
      monthlyBudgetMinor,
      totalSpentMinor,
      spendPercent: spendPct,
      currency,
      costPerHourMinor,
      budgetNotice,
      recentSessionsCount: weekSessions.length,
      recentExpensesCount: monthExpenses.length
    }
  },

  // ── 2. GOOGLE CALENDAR ──

  // Strict version: always requires a successful backend response.
  // Never falls back to localStorage. Used by the auth gate so it cannot be bypassed.
  async getCalendarConnectionStrict(userId) {
    const res = await fetch(`${API_BASE}/calendar`, { headers: getHeaders(userId) })
    if (!res.ok) throw new Error(`Calendar check failed: ${res.status}`)
    const data = await res.json()
    return data.calendar ?? { connected: false }
  },

  // Legacy version kept for non-gate uses (e.g. dashboard status checks).
  async getCalendarConnection(userId) {
    try {
      const res = await fetch(`${API_BASE}/calendar`, { headers: getHeaders(userId) })
      if (res.ok) {
        const data = await res.json()
        return data.calendar
      }
    } catch (_) {}
    const raw = localStorage.getItem(getLocalKey(userId, 'calendar'))
    return raw ? JSON.parse(raw) : { connected: false }
  },

  async connectCalendar(userId, returnTo = null) {
    const uid = userId || auth?.currentUser?.uid
    const body = { userId: uid }
    if (returnTo) body.returnTo = returnTo
    const res = await fetch(`${API_BASE}/calendar/connect`, {
      method: 'POST',
      headers: getHeaders(uid),
      body: JSON.stringify(body),
    })
    const data = await res.json()
    if (!res.ok || !data.authorizationUrl) {
      throw new Error(data.message || 'Unable to start Google Calendar connection.')
    }
    window.location.href = data.authorizationUrl
    return data
  },

  async disconnectCalendar(userId) {
    const res = await fetch(`${API_BASE}/calendar/disconnect`, {
      method: 'POST',
      headers: getHeaders(userId)
    })
    if (!res.ok) {
      const data = await res.json().catch(() => ({}))
      throw new Error(data.message || 'Could not disconnect Google Calendar.')
    }
    localStorage.removeItem(getLocalKey(userId, 'calendar'))
    return { connected: false }
  },

  async syncGoogleCalendar(userId) {
    const res = await fetch(`${API_BASE}/calendar/sync`, {
      method: 'POST',
      headers: getHeaders(userId)
    })
    const data = await res.json().catch(() => ({}))
    if (res.status === 401) {
      const error = new Error(data.message || 'Google Calendar access expired. Reconnect to continue syncing.')
      error.code = 'CALENDAR_TOKEN_EXPIRED'
      throw error
    }
    if (!res.ok) throw new Error(data.message || 'Calendar sync failed. Try again.')
    if (Array.isArray(data.events)) {
      writeLocalList(userId, 'events', data.events)
      return data.events
    }
    return this.getEvents(userId)
  },

  // ── VOICE SETTINGS ──
  async getVoiceSettings(userId) {
    try {
      const res = await fetch(`${API_BASE}/voice`, { headers: getHeaders(userId) })
      if (res.ok) {
        const data = await res.json()
        return data.settings
      }
    } catch (_) {}
    const raw = localStorage.getItem(getLocalKey(userId, 'voice'))
    return raw ? JSON.parse(raw) : {
      showMicButton: true,
      showReadAloud: true,
      voice: '',
      speed: 1.0,
      language: 'en-US',
      voiceEngine: 'browser'
    }
  },

  async saveVoiceSettings(userId, settings) {
    try {
      const res = await fetch(`${API_BASE}/voice`, {
        method: 'POST',
        headers: getHeaders(userId),
        body: JSON.stringify(settings)
      })
      if (res.ok) {
        const data = await res.json()
        localStorage.setItem(getLocalKey(userId, 'voice'), JSON.stringify(data.settings))
        return data.settings
      }
    } catch (_) {}
    const current = (await this.getVoiceSettings(userId)) || {}
    const updated = { ...current, ...settings }
    localStorage.setItem(getLocalKey(userId, 'voice'), JSON.stringify(updated))
    return updated
  },

  // ── PRIVACY DATA EXPORT & DELETE ──
  async exportData(userId) {
    try {
      const res = await fetch(`${API_BASE}/user-data/export`, { headers: getHeaders(userId) })
      if (res.ok) {
        const blob = await res.blob()
        const url = URL.createObjectURL(blob)
        const a = document.createElement('a')
        a.href = url
        a.download = `grove-study-data-${userId}.json`
        document.body.appendChild(a)
        a.click()
        document.body.removeChild(a)
        URL.revokeObjectURL(url)
        return
      }
    } catch (_) {}
    // Fallback client export
    const payload = {
      exportedAt: new Date().toISOString(),
      userId,
      studyPlan: await this.getStudyPlan(userId),
      budget: await this.getBudget(userId),
      sessions: await this.getSessions(userId),
      expenses: await this.getExpenses(userId),
      events: await this.getEvents(userId),
      tasks: await this.getTasks(userId),
      calendar: await this.getCalendarConnection(userId),
      voice: await this.getVoiceSettings(userId)
    }
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `grove-study-data-${userId}.json`
    document.body.appendChild(a)
    a.click()
    document.body.removeChild(a)
    URL.revokeObjectURL(url)
  },

  async deleteData(userId) {
    try {
      await fetch(`${API_BASE}/user-data/delete`, {
        method: 'DELETE',
        headers: getHeaders(userId)
      })
    } catch (_) {}
    // Clean local fallback keys
    localStorage.removeItem(getLocalKey(userId, 'plan'))
    localStorage.removeItem(getLocalKey(userId, 'budget'))
    localStorage.removeItem(getLocalKey(userId, 'sessions'))
    localStorage.removeItem(getLocalKey(userId, 'expenses'))
    localStorage.removeItem(getLocalKey(userId, 'events'))
    localStorage.removeItem(getLocalKey(userId, 'tasks'))
    localStorage.removeItem(getLocalKey(userId, 'calendar'))
    localStorage.removeItem(getLocalKey(userId, 'voice'))
    return { success: true }
  },

  // ── PODS & FAMILY PLANS (U & I) ──
  async getPods(userId) {
    try {
      const res = await fetch(`${API_BASE}/pods`, { headers: getHeaders(userId) })
      if (res.ok) {
        const data = await res.json()
        return data.pods
      }
    } catch (_) {}
    const raw = localStorage.getItem(getLocalKey(userId, 'pods'))
    return raw ? JSON.parse(raw) : []
  },

  async createPod(userId, data) {
    try {
      const res = await fetch(`${API_BASE}/pods`, {
        method: 'POST',
        headers: getHeaders(userId),
        body: JSON.stringify(data)
      })
      if (res.ok) {
        const resData = await res.json()
        return resData.pod
      }
    } catch (_) {}
    const pods = await this.getPods(userId)
    const newPod = {
      id: `pod_${Date.now()}`,
      podNumber: `POD-${String(pods.length + 1).padStart(4, '0')}`,
      name: data.name,
      description: data.description,
      inviteCode: Math.random().toString(36).substring(2, 8).toUpperCase(),
      isPrivate: data.isPrivate,
      members: [{
        userId,
        email: data.userEmail || '',
        username: data.userName || 'Student',
        dailyStreak: 3,
        graceSkipsUsed: 0
      }]
    }
    localStorage.setItem(getLocalKey(userId, 'pods'), JSON.stringify([newPod, ...pods]))
    return newPod
  },

  async joinPod(userId, code, { userEmail, userName }) {
    const res = await fetch(`${API_BASE}/pods/join/${code}`, {
      method: 'POST',
      headers: getHeaders(userId),
      body: JSON.stringify({ userEmail, userName })
    })
    const data = await res.json()
    if (!res.ok) {
      throw new Error(data.message || 'Unable to join pod.')
    }
    return data.pod
  },

  async getPod(podId, userId) {
    try {
      const res = await fetch(`${API_BASE}/pods/${podId}`, { headers: getHeaders(userId) })
      if (res.ok) {
        const data = await res.json()
        return data.pod
      }
    } catch (_) {}
    const pods = await this.getPods(userId)
    return pods.find(p => p.id === podId) || null
  },

  async leavePod(userId, podId) {
    try {
      await fetch(`${API_BASE}/pods/${podId}/leave`, {
        method: 'POST',
        headers: getHeaders(userId)
      })
    } catch (_) {}
    const pods = await this.getPods(userId)
    const remaining = pods.filter(p => p.id !== podId)
    localStorage.setItem(getLocalKey(userId, 'pods'), JSON.stringify(remaining))
  },

  async getLeaderboard(userId) {
    try {
      const res = await fetch(`${API_BASE}/pods/leaderboard`, { headers: getHeaders(userId) })
      if (res.ok) {
        const data = await res.json()
        return data.leaderboard
      }
    } catch (_) {}
    return [
      { podId: 'pod_demo_1', podNumber: 'POD-0012', name: 'Biochem Masters', membersCount: 6, points: 2850, rank: 1, bonusStreak: 5 },
      { podId: 'pod_demo_2', podNumber: 'POD-0034', name: 'Calc & Linear Alg', membersCount: 4, points: 2100, rank: 2, bonusStreak: 3 },
      { podId: 'pod_demo_3', podNumber: 'POD-0042', name: 'Late Night Readers', membersCount: 5, points: 1950, rank: 3, bonusStreak: 2 }
    ]
  },

  // ── WhatsApp Notifications API ──
  async getWhatsAppConfig(userId) {
    try {
      const raw = localStorage.getItem(getLocalKey(userId, 'whatsapp_config'))
      if (raw) return JSON.parse(raw)
    } catch (_) {}
    return {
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
    }
  },

  async saveWhatsAppConfig(userId, config) {
    localStorage.setItem(getLocalKey(userId, 'whatsapp_config'), JSON.stringify(config))
    return config
  },

  async sendWhatsAppNotification(userId, { phone, message, provider, configOverride = {} }) {
    const config = await this.getWhatsAppConfig(userId)
    const targetPhone = phone || config.phone
    if (!targetPhone) {
      throw new Error('Please enter a WhatsApp phone number with country code (e.g. +1234567890).')
    }
    const cleanDigits = targetPhone.replace(/\D/g, '')
    const waLink = `https://wa.me/${cleanDigits}?text=${encodeURIComponent(message)}`

    const payload = {
      phone: targetPhone,
      message,
      provider: provider || config.provider || 'auto',
      account_sid: configOverride.accountSid || config.accountSid || undefined,
      auth_token: configOverride.authToken || config.authToken || undefined,
      from_number: configOverride.fromNumber || config.fromNumber || undefined,
      meta_token: configOverride.metaToken || config.metaToken || undefined,
      phone_number_id: configOverride.phoneNumberId || config.phoneNumberId || undefined,
      webhook_url: configOverride.webhookUrl || config.webhookUrl || undefined,
    }

    try {
      const res = await apiFetch(`${ED_RESEARCH_API}/api/whatsapp/send`, {
        method: 'POST',
        headers: getHeaders(userId),
        body: JSON.stringify(payload),
      })
      const data = await res.json().catch(() => ({}))
      if (res.ok) {
        return { ...data, waLink }
      }
      return {
        success: false,
        fallback: true,
        waLink,
        error: data.detail || data.error || data.message || 'Delivery error.',
      }
    } catch (_) {
      return {
        success: false,
        fallback: true,
        waLink,
        error: 'Backend API offline. Click the direct link to dispatch via WhatsApp.',
      }
    }
  },

  // ── Notes ──────────────────────────────────────────────────────────────────
  // GET  /notes?q=…&trash=0|1
  async getNotes(userId, opts = {}) {
    const params = new URLSearchParams()
    if (opts.q)     params.set('q', opts.q)
    if (opts.trash) params.set('trash', '1')
    const qs = params.toString()
    try {
      const res = await fetch(`${API_BASE}/notes${qs ? '?' + qs : ''}`, { headers: getHeaders(userId) })
      if (res.ok) {
        const data = await res.json()
        const list = data.notes || data || []
        if (!opts.q && !opts.trash) writeLocalList(userId, 'notes', list)
        return list
      }
    } catch (_) {}
    // Offline fallback — filter locally
    let local = readLocalList(userId, 'notes')
    if (opts.trash) local = local.filter(n => Boolean(n.deletedAt || n.deleted_at))
    else            local = local.filter(n => !n.deletedAt && !n.deleted_at)
    if (opts.q) {
      const q = opts.q.toLowerCase()
      local = local.filter(n =>
        (n.title || '').toLowerCase().includes(q) ||
        (n.body  || '').toLowerCase().includes(q)
      )
    }
    return local
  },

  // POST /notes
  async createNote(userId, noteData = {}) {
    const body = noteData.body || ''
    const title = noteTitleFromBody(body)
    const snippet = body.slice(0, 160).replace(/\n/g, ' ')
    const now = new Date().toISOString()
    try {
      const res = await fetch(`${API_BASE}/notes`, {
        method: 'POST',
        headers: getHeaders(userId),
        body: JSON.stringify({ ...noteData, title }),
      })
      if (res.ok) {
        const data = await res.json()
        const created = data.note || data
        const local = readLocalList(userId, 'notes')
        writeLocalList(userId, 'notes', [created, ...local])
        return created
      }
    } catch (_) {}
    // Offline — create locally
    const newNote = {
      id: `local_${Date.now()}`, title, snippet, body, pinned: Boolean(noteData.pinned),
      updatedAt: now, created_at: now,
      courseId: noteData.courseId || null, sessionId: noteData.sessionId || null,
    }
    const local = readLocalList(userId, 'notes')
    writeLocalList(userId, 'notes', [newNote, ...local])
    return newNote
  },

  // PATCH /notes/:id
  async updateNote(userId, noteId, patch = {}) {
    if (patch.body !== undefined) {
      patch.title   = noteTitleFromBody(patch.body)
      patch.snippet = patch.body.slice(0, 160).replace(/\n/g, ' ')
    }
    patch.updatedAt = new Date().toISOString()
    const local = readLocalList(userId, 'notes')
    writeLocalList(userId, 'notes', local.map(n => n.id === noteId ? { ...n, ...patch } : n))
    try {
      const res = await fetch(`${API_BASE}/notes/${noteId}`, {
        method: 'PATCH',
        headers: getHeaders(userId),
        body: JSON.stringify(patch),
      })
      if (res.ok) {
        const data = await res.json()
        return data.note || data
      }
    } catch (_) {}
    return { id: noteId, ...patch }
  },

  // DELETE /notes/:id  (soft-delete / move to trash)
  async deleteNote(userId, noteId) {
    const now = new Date().toISOString()
    const local = readLocalList(userId, 'notes')
    writeLocalList(userId, 'notes', local.map(n => n.id === noteId ? { ...n, deletedAt: now } : n))
    try {
      const res = await fetch(`${API_BASE}/notes/${noteId}`, {
        method: 'DELETE',
        headers: getHeaders(userId),
      })
      return res.ok
    } catch (_) { return false }
  },

  // POST /notes/:id/restore
  async restoreNote(userId, noteId) {
    const local = readLocalList(userId, 'notes')
    writeLocalList(userId, 'notes', local.map(n =>
      n.id === noteId ? { ...n, deletedAt: undefined, deleted_at: undefined } : n
    ))
    try {
      const res = await fetch(`${API_BASE}/notes/${noteId}/restore`, {
        method: 'POST',
        headers: getHeaders(userId),
      })
      if (res.ok) {
        const data = await res.json()
        return data.note || data
      }
    } catch (_) {}
    return local.find(n => n.id === noteId) || null
  },

  // DELETE /notes/:id/permanent
  async permanentDeleteNote(userId, noteId) {
    const local = readLocalList(userId, 'notes')
    writeLocalList(userId, 'notes', local.filter(n => n.id !== noteId))
    try {
      const res = await fetch(`${API_BASE}/notes/${noteId}/permanent`, {
        method: 'DELETE',
        headers: getHeaders(userId),
      })
      return res.ok
    } catch (_) { return false }
  },
}

