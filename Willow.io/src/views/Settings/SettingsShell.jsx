import React from 'react'
import { Link, useLocation } from 'wouter'
import { Moon, Sun } from 'lucide-react'
import { useTheme } from '../../theme'
import {
  User,
  BookOpen,
  FolderOpen,
  LifeBuoy,
  MessageCircle,
  Link2,
} from 'lucide-react'

const SECTIONS = [
  { id: 'profile',    label: 'Profile',          path: '/settings/profile',    Icon: User },
  { id: 'tracker',    label: 'Study tracker',    path: '/settings/tracker',    Icon: BookOpen },
  { id: 'telegram',   label: 'Telegram alerts',  path: '/settings/telegram',   Icon: MessageCircle },
  { id: 'documents',  label: 'Documents',        path: '/settings/documents',  Icon: FolderOpen },
  { id: 'notion',     label: 'Notion',           path: '/settings/notion',     Icon: Link2 },
  { id: 'support',    label: 'Contact support',  path: '/settings/support',    Icon: LifeBuoy },
]

export default function SettingsShell({ children }) {
  const [location] = useLocation()
  const { theme, toggleTheme } = useTheme()

  function isActive(path) {
    // /settings itself → default to profile
    if (path === '/settings/profile' && (location === '/settings' || location === '/settings/')) return true
    return location === path || location.startsWith(path + '/')
  }

  return (
    <div className="settings-shell">
      {/* LEFT SIDEBAR (desktop) / top scroll-tab (mobile) */}
      <nav className="settings-sidebar" aria-label="Settings sections">
        <div className="settings-sidebar-header">
          <h1>Settings</h1>
        </div>
        <ul className="settings-nav-list" role="list">
          {SECTIONS.map(({ id, label, path, Icon }) => {
            const active = isActive(path)
            return (
              <li key={id}>
                <Link
                  href={path}
                  className={`settings-nav-item${active ? ' active' : ''}`}
                  aria-current={active ? 'page' : undefined}
                >
                  <Icon size={16} className="settings-nav-icon" />
                  <span>{label}</span>
                </Link>
              </li>
            )
          })}
        </ul>
      </nav>

      {/* CONTENT PANEL */}
      <main className="settings-content" id="settings-main">
        <div className="settings-content-toolbar">
          <button
            type="button"
            className="settings-theme-toggle"
            onClick={toggleTheme}
            aria-label={`Change theme from ${theme}`}
          >
            {theme === 'woods' ? <Sun size={16} aria-hidden="true" /> : <Moon size={16} aria-hidden="true" />}
            <span>Theme: {theme[0].toUpperCase() + theme.slice(1)} · Change</span>
          </button>
        </div>
        {children}
      </main>
    </div>
  )
}
