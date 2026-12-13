import { useCallback, useEffect, useState } from 'react'

const THEME_KEY = 'grove_theme'

export function getTheme() {
  const stored = (() => { try { return localStorage.getItem(THEME_KEY) || localStorage.getItem('willow_theme') } catch { return null } })()
  if (stored === 'light') return 'woods'
  if (stored === 'dark' || stored === 'woods' || stored === 'mist') return stored
  return 'dark'
}

export function applyTheme(theme) {
  const next = ['dark', 'woods', 'mist'].includes(theme) ? theme : 'dark'
  document.documentElement.dataset.theme = next
  try {
    localStorage.setItem(THEME_KEY, next)
  } catch {
    // Theme still applies for this session if storage is unavailable.
  }
  const meta = document.querySelector('meta[name="theme-color"]')
  if (meta) meta.setAttribute('content', ({ dark: '#09162A', woods: '#314C3B', mist: '#1E2023' })[next])
}

export function useTheme() {
  const [theme, setThemeState] = useState(getTheme)

  useEffect(() => {
    applyTheme(theme)
  }, [theme])

  const setTheme = useCallback((next) => {
    setThemeState(['dark', 'woods', 'mist'].includes(next) ? next : 'dark')
  }, [])

  const toggleTheme = useCallback(() => {
    setThemeState((prev) => (prev === 'dark' ? 'woods' : prev === 'woods' ? 'mist' : 'dark'))
  }, [])

  return { theme, setTheme, toggleTheme }
}

