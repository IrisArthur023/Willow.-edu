import { useState, useEffect, createContext, useContext, useCallback } from 'react'
import { auth } from './Auth/firebase'
import { onAuthStateChanged, signOut } from 'firebase/auth'

const AuthContext = createContext({ user: undefined })

export function AuthProvider({ children }) {
  const [user, setUser] = useState(undefined) // undefined = loading

  useEffect(() => {
    try {
      const unsub = onAuthStateChanged(
        auth,
        (u) => {
          if (u) {
            setUser({
              ...u,
              uid: u.uid,
              id: u.uid,
              email: u.email,
              displayName: u.displayName || u.email?.split('@')[0],
              name: u.displayName || u.email?.split('@')[0],
            })
          } else {
            setUser(null)
          }
        },
        (err) => {
          console.error('Firebase auth state error:', err)
          setUser(null)
        }
      )
      return unsub
    } catch (err) {
      console.error('Firebase auth initialization error:', err)
      setUser(null)
    }
  }, [])

  const login = useCallback((u) => {
    if (u) {
      setUser({
        ...u,
        uid: u.uid || u.id,
        id: u.uid || u.id,
        displayName: u.displayName || u.name,
        name: u.displayName || u.name,
      })
    } else {
      setUser(null)
    }
  }, [])

  const logout = useCallback(async () => {
    try {
      await signOut(auth)
    } catch (err) {
      console.error('Firebase signOut error:', err)
    }
    setUser(null)
  }, [])

  return (
    <AuthContext.Provider value={{ user, login, logout }}>
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  return ctx || { user: undefined }
}
