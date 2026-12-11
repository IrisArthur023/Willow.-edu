import { apiFetch, authHeaders } from './api'
import { mockMode } from './contracts'

const API_BASE = import.meta.env.VITE_STUDY_API_URL || 'https://willow-edu-4.onrender.com/api/study'

const collections = {
  portfolio: '/portfolio', skills: '/skills', applications: '/applications', contacts: '/contacts',
  flashcards: '/flashcards', habits: '/habits', reflections: '/reflections', goals: '/goals',
}

function mockKey(userId, name) { return `grove_mock_${userId || 'guest'}_${name}` }
function readMock(userId, name) {
  try { return JSON.parse(localStorage.getItem(mockKey(userId, name)) || '[]') } catch { return [] }
}
function writeMock(userId, name, value) { localStorage.setItem(mockKey(userId, name), JSON.stringify(value)) }

let photoDbPromise
function photoDb() {
  if (!globalThis.indexedDB) return Promise.resolve(null)
  if (!photoDbPromise) photoDbPromise = new Promise(resolve => {
    const request = indexedDB.open('grove_feature_mocks', 1)
    request.onupgradeneeded = () => request.result.createObjectStore('photos', { keyPath: 'userId' })
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => resolve(null)
  })
  return photoDbPromise
}
async function readMockPhotos(userId) {
  const db = await photoDb()
  if (!db) return readMock(userId, 'photos')
  return new Promise(resolve => {
    const request = db.transaction('photos', 'readonly').objectStore('photos').get(userId || 'guest')
    request.onsuccess = () => resolve(request.result?.items || [])
    request.onerror = () => resolve([])
  })
}
async function writeMockPhotos(userId, items) {
  const db = await photoDb()
  if (!db) { writeMock(userId, 'photos', items); return }
  await new Promise(resolve => {
    const request = db.transaction('photos', 'readwrite').objectStore('photos').put({ userId: userId || 'guest', items })
    request.onsuccess = request.onerror = () => resolve()
  })
}

async function requestCollection(userId, name, method = 'GET', value, id) {
  const base = collections[name]
  if (!base) throw new Error(`Unknown feature collection: ${name}`)
  if (mockMode) {
    const list = readMock(userId, name)
    if (method === 'GET') return list
    if (method === 'POST') {
      const item = { id: `mock_${Date.now()}`, createdAt: new Date().toISOString(), ...value }
      writeMock(userId, name, [item, ...list])
      return item
    }
    const updated = method === 'DELETE' ? list.filter(item => item.id !== id) : list.map(item => item.id === id ? { ...item, ...value, updatedAt: new Date().toISOString() } : item)
    writeMock(userId, name, updated)
    return updated.find(item => item.id === id) || null
  }
  const url = `${API_BASE}${base}${id ? `/${encodeURIComponent(id)}` : ''}`
  const response = await apiFetch(url, {
    method,
    headers: { 'Content-Type': 'application/json', ...authHeaders(userId) },
    ...(value === undefined ? {} : { body: JSON.stringify(value) }),
  })
  const payload = await response.json().catch(() => ({}))
  if (!response.ok) throw new Error(payload.message || `Could not load ${name} (${response.status}).`)
  if (method === 'GET') return payload[name] || payload.items || []
  return payload.item || payload[name.slice(0, -1)] || payload
}

export const featureApi = {
  mockMode,
  async listPhotos(uid, season) {
    if (mockMode) return (await readMockPhotos(uid)).filter(photo => !season || photo.season === season)
    const params = new URLSearchParams()
    if (season) params.set('season', season)
    const response = await apiFetch(`${API_BASE}/photos${params.size ? `?${params}` : ''}`, { headers: authHeaders(uid) })
    const payload = await response.json().catch(() => ({}))
    if (!response.ok) throw new Error(payload.message || 'Could not load your seasonal photos.')
    return payload.photos || []
  },
  async uploadPhoto(uid, season, file) {
    if (!file?.type?.startsWith('image/')) throw new Error('Choose an image file.')
    if (file.size > 15 * 1024 * 1024) throw new Error('Choose an image smaller than 15 MB.')
    const photoData = await resizePhoto(file)
    if (mockMode) {
      const allPhotos = await readMockPhotos(uid)
      const photos = allPhotos.filter(photo => photo.season === season)
      if (photos.length >= 12) throw new Error('You can add up to 12 photos for each season.')
      const photo = { id: `mock_photo_${Date.now()}`, season, src: photoData, label: file.name.replace(/\.[^.]+$/, '').slice(0, 80) }
      await writeMockPhotos(uid, [...allPhotos, photo])
      return photo
    }
    const form = new FormData()
    form.append('season', season)
    form.append('photo', dataUrlToBlob(photoData), `${season}-photo.jpg`)
    const response = await apiFetch(`${API_BASE}/photos`, { method: 'POST', headers: authHeaders(uid), body: form })
    const payload = await response.json().catch(() => ({}))
    if (!response.ok) throw new Error(payload.message || 'Could not upload this photo.')
    return payload.photo || payload
  },
  async deletePhoto(uid, photoId) {
    if (mockMode) {
      await writeMockPhotos(uid, (await readMockPhotos(uid)).filter(photo => photo.id !== photoId))
      return true
    }
    const response = await apiFetch(`${API_BASE}/photos/${encodeURIComponent(photoId)}`, { method: 'DELETE', headers: authHeaders(uid) })
    if (!response.ok) throw new Error('Could not remove this photo.')
    return true
  },
  list: (uid, name) => requestCollection(uid, name),
  create: (uid, name, item) => requestCollection(uid, name, 'POST', item),
  update: (uid, name, id, patch) => requestCollection(uid, name, 'PATCH', patch, id),
  remove: (uid, name, id) => requestCollection(uid, name, 'DELETE', undefined, id),
  searchEncyclopedia: async (query) => {
    if (mockMode) return []
    const url = new URL(`${API_BASE}/encyclopedia/search`, window.location.origin)
    url.searchParams.set('q', query)
    const response = await apiFetch(url)
    const payload = await response.json().catch(() => ({}))
    if (!response.ok) throw new Error(payload.message || 'Search is unavailable right now.')
    return payload.results || []
  },
  getEncyclopediaEntry: async (id) => {
    if (mockMode) return null
    const response = await apiFetch(`${API_BASE}/encyclopedia/entries/${encodeURIComponent(id)}`)
    const payload = await response.json().catch(() => ({}))
    if (!response.ok) throw new Error(payload.message || 'This entry could not be loaded.')
    return payload.entry || null
  },
  askEncyclopedia: async (question) => {
    if (mockMode) return { answer: null, sources: [] }
    const response = await apiFetch(`${API_BASE}/encyclopedia/ask`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ question }) })
    const payload = await response.json().catch(() => ({}))
    if (!response.ok) throw new Error(payload.message || 'Your question could not be answered right now.')
    return payload
  },
  createPodDeadline: async (podId, data) => {
    const response = await apiFetch(`${API_BASE}/pods/${encodeURIComponent(podId)}/deadlines`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) })
    const payload = await response.json().catch(() => ({}))
    if (!response.ok) throw new Error(payload.message || 'Could not share this deadline.')
    return payload.deadline || payload
  },
  createPodFocusSession: async (podId, data) => {
    const response = await apiFetch(`${API_BASE}/pods/${encodeURIComponent(podId)}/focus-sessions`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) })
    const payload = await response.json().catch(() => ({}))
    if (!response.ok) throw new Error(payload.message || 'Could not share this focus session.')
    return payload.session || payload
  },
  reviewFlashcard: async (uid, cardId, rating) => {
    if (mockMode) {
      const cards = readMock(uid, 'flashcards')
      const card = cards.find(item => item.id === cardId)
      if (!card) throw new Error('Flashcard not found.')
      const repetitions = rating >= 2 ? (card.repetitions || 0) + 1 : 0
      const intervalDays = repetitions === 0 ? 1 : repetitions === 1 ? 3 : Math.min(90, (card.intervalDays || 3) * 2)
      const updated = { ...card, repetitions, intervalDays, nextReviewAt: new Date(Date.now() + intervalDays * 86400000).toISOString(), lastRating: rating }
      writeMock(uid, 'flashcards', cards.map(item => item.id === cardId ? updated : item))
      return updated
    }
    const response = await apiFetch(`${API_BASE}/flashcards/${encodeURIComponent(cardId)}/review`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ rating }) })
    const payload = await response.json().catch(() => ({}))
    if (!response.ok) throw new Error(payload.message || 'Could not save this review.')
    return payload.card || payload
  },
  checkHabit: async (uid, habitId, date, complete) => {
    if (mockMode) {
      const habits = readMock(uid, 'habits')
      const updated = habits.map(habit => {
        if (habit.id !== habitId) return habit
        const days = new Set(habit.completedDates || [])
        if (complete) days.add(date); else days.delete(date)
        return { ...habit, completedDates: [...days] }
      })
      writeMock(uid, 'habits', updated)
      return updated.find(habit => habit.id === habitId)
    }
    const response = await apiFetch(`${API_BASE}/habits/${encodeURIComponent(habitId)}/check-ins`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ date, complete }) })
    const payload = await response.json().catch(() => ({}))
    if (!response.ok) throw new Error(payload.message || 'Could not save this habit check-in.')
    return payload.habit || payload
  },
}

async function resizePhoto(file) {
  const bitmap = await createImageBitmap(file)
  const scale = Math.min(1, 1200 / bitmap.width, 900 / bitmap.height)
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(bitmap.width * scale))
  canvas.height = Math.max(1, Math.round(bitmap.height * scale))
  const context = canvas.getContext('2d')
  if (!context) throw new Error('This image could not be prepared in your browser.')
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  bitmap.close?.()
  return canvas.toDataURL('image/jpeg', 0.78)
}

function dataUrlToBlob(dataUrl) {
  const [header, content] = dataUrl.split(',')
  const mime = header.match(/:(.*?);/)?.[1] || 'image/jpeg'
  const bytes = atob(content)
  const array = new Uint8Array(bytes.length)
  for (let index = 0; index < bytes.length; index += 1) array[index] = bytes.charCodeAt(index)
  return new Blob([array], { type: mime })
}
