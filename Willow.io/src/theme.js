const FIXED_THEME = 'synapse'
const FIXED_BACKGROUND = '#1D1D1D'

export function getTheme() {
  return FIXED_THEME
}

export function applyTheme() {
  document.documentElement.dataset.theme = FIXED_THEME
  try {
    localStorage.removeItem('grove_theme')
    localStorage.removeItem('willow_theme')
  } catch {
    // The fixed palette still applies if storage is unavailable.
  }

  const meta = document.querySelector('meta[name="theme-color"]')
  if (meta) meta.setAttribute('content', FIXED_BACKGROUND)
  return FIXED_THEME
}
