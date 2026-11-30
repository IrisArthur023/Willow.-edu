import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react'
import { authApi, setSessionToken } from './services/api'

const avatarKey = (id) => `grove_user_${id}_avatar`

function withProfile(user) {
  if (!user) return null
  const id = user.uid || user.id
  let avatar = user.avatar || null
  try { avatar = localStorage.getItem(avatarKey(id)) || avatar } catch {}
  const name = user.username || user.displayName || user.name || user.email?.split('@')[0] || 'Student'
  return { ...user, uid: id, id, username: name, displayName: name, name, avatar }
}

const AuthContext = createContext({ user: undefined })

export function AuthProvider({ children }) {
  const [user, setUser] = useState(undefined)
  const userRef = useRef(null)
  const applyUser = useCallback((next) => {
    const profile = withProfile(next)
    userRef.current = profile
    setUser(profile)
    return profile
  }, [])

  useEffect(() => {
    let active = true
    authApi.session().then((result) => {
      if (active) applyUser(result.user || null)
    }).catch(() => {
      setSessionToken(null)
      if (active) applyUser(null)
    })
    return () => { active = false }
  }, [applyUser])

  const login = useCallback((result) => {
    if (result?.token) setSessionToken(result.token)
    return applyUser(result?.user || result)
  }, [applyUser])

  const logout = useCallback(async () => {
    try { await authApi.signOut() } catch {}
    setSessionToken(null)
    applyUser(null)
  }, [applyUser])

  const updateAvatar = useCallback((dataUrl) => {
    const current = userRef.current
    const id = current?.uid || current?.id
    if (!id) return
    try {
      if (dataUrl) localStorage.setItem(avatarKey(id), dataUrl)
      else localStorage.removeItem(avatarKey(id))
    } catch {}
    applyUser({ ...current, avatar: dataUrl || null })
  }, [applyUser])

  return <AuthContext.Provider value={{ user, login, logout, updateAvatar }}>{children}</AuthContext.Provider>
}

export function useAuth() {
  return useContext(AuthContext) || { user: undefined }
}
