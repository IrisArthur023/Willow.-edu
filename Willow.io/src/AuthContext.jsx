import { useState, useEffect, createContext, useContext } from 'react'
import { auth } from './Auth/firebase'
import { onAuthStateChanged } from 'firebase/auth'

const AuthContext = createContext({ user: undefined })

export function AuthProvider({ children }) {
  const [user, setUser] = useState(undefined) // undefined = loading

  useEffect(() => {
    try {
      const unsub = onAuthStateChanged(
        auth,
        (u) => setUser(u ?? null),
        (err) => {
          console.error("Firebase auth state error:", err)
          setUser(null)
        }
      )
      return unsub
    } catch (err) {
      console.error("Firebase auth initialization error:", err)
      setUser(null)
    }
  }, [])

  return (
    <AuthContext.Provider value={{ user }}>
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  return ctx || { user: undefined }
}
