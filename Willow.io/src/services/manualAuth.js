// Backwards-compatible adapter. Session tokens stay in memory and the backend
// should also issue an HttpOnly, Secure, SameSite cookie for browser refreshes.
import { authApi, getSessionToken, setSessionToken } from './api'

export const manualAuth = {
  getToken: getSessionToken,
  setToken(token) { setSessionToken(token) },
  register: (email, password, name) => authApi.signUp(email, password, name),
  login: (email, password) => authApi.signIn(email, password),
  async getMe() {
    try { return (await authApi.session()).user || null } catch { return null }
  },
  async logout() {
    try { await authApi.signOut() } finally { setSessionToken(null) }
  },
}
