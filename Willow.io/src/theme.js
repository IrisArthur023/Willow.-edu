import { useCallback, useEffect, useRef, useState } from 'react'

const THEME_KEY = 'grove_theme'

export function getTheme() {
  const stored = (() => { try { return localStorage.getItem(THEME_KEY) || localStorage.getItem('willow_theme') } catch { return null } })()
  if (stored === 'light' || stored === 'dark') return stored
  return window.matchMedia?.('(prefers-color-scheme: light)').matches ? 'light' : 'dark'
}

export function applyTheme(theme) {
  const next = theme === 'light' ? 'light' : 'dark'
  document.documentElement.dataset.theme = next
  try {
    localStorage.setItem(THEME_KEY, next)
  } catch {
    // Theme still applies for this session if storage is unavailable.
  }
  const meta = document.querySelector('meta[name="theme-color"]')
  if (meta) meta.setAttribute('content', next === 'light' ? '#F5F3EE' : '#20231F')
}

export function useTheme() {
  const [theme, setThemeState] = useState(getTheme)
  const userSelectedTheme = useRef((() => { try { return Boolean(localStorage.getItem(THEME_KEY) || localStorage.getItem('willow_theme')) } catch { return false } })())

  useEffect(() => {
    applyTheme(theme)
  }, [theme])

  useEffect(() => {
    const media = window.matchMedia?.('(prefers-color-scheme: light)')
    if (!media) return undefined
    if (userSelectedTheme.current) return undefined
    const update = event => setThemeState(event.matches ? 'light' : 'dark')
    media.addEventListener?.('change', update)
    return () => media.removeEventListener?.('change', update)
  }, [])

  const setTheme = useCallback((next) => {
    userSelectedTheme.current = true
    setThemeState(next === 'light' ? 'light' : 'dark')
  }, [])

  const toggleTheme = useCallback(() => {
    userSelectedTheme.current = true
    setThemeState((prev) => (prev === 'light' ? 'dark' : 'light'))
  }, [])

  return { theme, setTheme, toggleTheme }
}

