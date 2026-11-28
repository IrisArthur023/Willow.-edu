import { useState, useEffect, useRef, createContext, useContext, useCallback } from 'react'

const ACTIVE_USER_KEY = 'willow_active_user'
const avatarKey = (id) => `willow_user_${id}_avatar`

function readCachedUser() {
  try {
    const raw = localStorage.getItem(ACTIVE_USER_KEY)
    return raw ? JSON.parse(raw) : null
  } catch {
    return null
  }
}

function readAvatar(id) {
  if (!id) return null
  try {
    return localStorage.getItem(avatarKey(id))
  } catch {
    return null
  }
}

function buildUser(u, extra = {}) {
  const id = u.uid || u.id
  const storedUsername =
    extra.username ||
    u.username ||
    u.displayName ||
    (id ? localStorage.getItem(`willow_user_${id}_username`) : null) ||
    (u.email ? localStorage.getItem(`willow_user_${u.email.toLowerCase()}_username`) : null) ||
    u.name ||
    u.email?.split('@')[0] ||
    'Student'
  return {
    ...u,
    uid: id,
    id,
    username: storedUsername,
    displayName: storedUsername,
    name: storedUsername,
    avatar: readAvatar(id) || u.avatar || null,
  }
}

const AuthContext = createContext({ user: undefined })

export function AuthProvider({ children }) {
  const [user, setUser] = useState(undefined) // undefined = still loading
  const userRef = useRef(null)

  const applyUser = useCallback((next) => {
    userRef.current = next
    setUser(next)
  }, [])

  const cacheUser = useCallback((next) => {
    try {
      localStorage.setItem(ACTIVE_USER_KEY, JSON.stringify(next))
    } catch (err) {
      console.error('Could not cache active user:', err)
    }
  }, [])

  const clearCachedUser = useCallback(() => {
    try {
      localStorage.removeItem(ACTIVE_USER_KEY)
    } catch (err) {
      console.error('Could not clear cached user:', err)
    }
  }, [])

  // On mount: restore session from localStorage (no Firebase dependency)
  useEffect(() => {
    const cached = readCachedUser()
    applyUser(cached || null)
  }, [applyUser])

  const login = useCallback((u) => {
    if (!u) {
      clearCachedUser()
      applyUser(null)
      return
    }
    const userObj = buildUser(u)
    applyUser(userObj)
    cacheUser(userObj)
  }, [applyUser, cacheUser, clearCachedUser])

  const logout = useCallback(() => {
    clearCachedUser()
    applyUser(null)
  }, [applyUser, clearCachedUser])

  const updateAvatar = useCallback((dataUrl) => {
    const current = userRef.current
    const id = current?.uid || current?.id
    if (!id) return
    const next = { ...current, avatar: dataUrl || null }
    try {
      if (dataUrl) localStorage.setItem(avatarKey(id), dataUrl)
      else localStorage.removeItem(avatarKey(id))
    } catch (err) {
      console.error('Could not store avatar:', err)
    }
    applyUser(next)
    cacheUser(next)
  }, [applyUser, cacheUser])

  return (
    <AuthContext.Provider value={{ user, login, logout, updateAvatar }}>
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  return ctx || { user: undefined }
}
