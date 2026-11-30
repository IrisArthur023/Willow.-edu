import React from 'react'
import { Link, useLocation } from 'wouter'
import {
  User,
  MessageSquare,
  Volume2,
  Cpu,
  CreditCard,
  ShieldCheck,
  Image,
} from 'lucide-react'

const SECTIONS = [
  { id: 'profile',        label: 'Profile',             path: '/settings/profile',        Icon: User },
  { id: 'notifications',  label: 'WhatsApp & Alerts',   path: '/settings/notifications',  Icon: MessageSquare },
  { id: 'voice',          label: 'Voice',                path: '/settings/voice',          Icon: Volume2 },
  { id: 'ai',             label: 'AI access',            path: '/settings/ai',             Icon: Cpu },
  { id: 'billing',        label: 'Plan & billing',       path: '/settings/billing',        Icon: CreditCard },
  { id: 'privacy',        label: 'Privacy & data',       path: '/settings/privacy',        Icon: ShieldCheck },
  { id: 'photos',         label: 'Calendar photos',       path: '/settings/photos',         Icon: Image },
]

export default function SettingsShell({ children }) {
  const [location] = useLocation()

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
        {children}
      </main>
    </div>
  )
}
