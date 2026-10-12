/**
 * Client service for connecting to the JavaScript Manual Auth Micro Backend.
 * Default endpoint: http://localhost:5000/api/auth
 */

const API_BASE = import.meta.env.VITE_AUTH_API_URL || 'http://localhost:5000/api/auth'
const TOKEN_KEY = 'willow_auth_token'

export const manualAuth = {
  /**
   * Get the stored JWT token
   */
  getToken() {
    return localStorage.getItem(TOKEN_KEY)
  },

  /**
   * Store JWT token
   */
  setToken(token) {
    if (token) {
      localStorage.setItem(TOKEN_KEY, token)
    } else {
      localStorage.removeItem(TOKEN_KEY)
    }
  },

  /**
   * Register a new user
   * @param {string} email
   * @param {string} password
   * @param {string} [name]
   */
  async register(email, password, name) {
    const res = await fetch(`${API_BASE}/register`, {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password, name })
    })

    const data = await res.json()
    if (!res.ok) {
      throw new Error(data.message || 'Registration failed')
    }

    return data
  },

  /**
   * Log in an existing user
   * @param {string} email
   * @param {string} password
   */
  async login(email, password) {
    const res = await fetch(`${API_BASE}/login`, {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password })
    })

    const data = await res.json()
    if (!res.ok) {
      throw new Error(data.message || 'Login failed')
    }

    return data
  },

  /**
   * Fetch current authenticated user profile using saved token
   */
  async getMe() {
    const res = await fetch(`${API_BASE}/me`, {
      credentials: 'include',
    })

    if (!res.ok) {
      if (res.status === 401) {
        this.setToken(null) // Token expired or invalid
      }
      return null
    }

    const data = await res.json()
    return data.user
  },

  /**
   * Log out and clear stored token
   */
  async logout() {
    try {
      await fetch(`${API_BASE}/logout`, { method: 'POST', credentials: 'include' })
    } catch (_) {
      // Ignore network errors on logout
    }
    this.setToken(null)
  }
}
