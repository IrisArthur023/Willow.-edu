import { useCallback, useEffect, useState } from 'react'

const THEME_KEY = 'grove_theme'
export const VALID_THEMES = ['auto', 'light', 'dark', 'woods', 'mist']
const RESOLVED_META_COLORS = {
  light: '#F5F3EE',
  dark: '#1B1F1C',
  woods: '#314C3B',
  mist: '#1E2023',
}

export function getSystemTheme() {
  if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
  }
  return 'light'
}

export function getResolvedTheme(theme = getTheme()) {
  if (theme === 'auto') return getSystemTheme()
  return ['light', 'dark', 'woods', 'mist'].includes(theme) ? theme : 'light'
}

export function getTheme() {
  const stored = (() => {
    try {
      return localStorage.getItem(THEME_KEY) || localStorage.getItem('willow_theme')
    } catch {
      return null
    }
  })()
  if (stored && VALID_THEMES.includes(stored)) return stored
  return 'auto'
}

export function applyTheme(theme) {
  const pref = VALID_THEMES.includes(theme) ? theme : 'auto'
  const resolved = getResolvedTheme(pref)
  document.documentElement.dataset.theme = resolved
  document.documentElement.dataset.themePref = pref
  try {
    localStorage.setItem(THEME_KEY, pref)
  } catch {
    // Theme still applies for this session if storage is unavailable.
  }
  const meta = document.querySelector('meta[name="theme-color"]')
  if (meta) meta.setAttribute('content', RESOLVED_META_COLORS[resolved] || RESOLVED_META_COLORS.light)
  return resolved
}

export function useTheme() {
  const [theme, setThemeState] = useState(getTheme)
  const [systemTheme, setSystemTheme] = useState(getSystemTheme)

  useEffect(() => {
    applyTheme(theme)
  }, [theme, systemTheme])

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return undefined
    const mq = window.matchMedia('(prefers-color-scheme: dark)')
    const onChange = (event) => {
      setSystemTheme(event.matches ? 'dark' : 'light')
    }
    if (typeof mq.addEventListener === 'function') {
      mq.addEventListener('change', onChange)
      return () => mq.removeEventListener('change', onChange)
    }
    if (typeof mq.addListener === 'function') {
      mq.addListener(onChange)
      return () => mq.removeListener(onChange)
    }
    return undefined
  }, [])

  const setTheme = useCallback((next) => {
    setThemeState(VALID_THEMES.includes(next) ? next : 'auto')
  }, [])

  const toggleTheme = useCallback(() => {
    setThemeState((prev) => {
      const order = ['auto', 'light', 'dark', 'woods', 'mist']
      const idx = order.indexOf(prev)
      return order[(idx + 1) % order.length]
    })
  }, [])

  const resolvedTheme = theme === 'auto' ? systemTheme : getResolvedTheme(theme)

  return { theme, resolvedTheme, setTheme, toggleTheme }
}

