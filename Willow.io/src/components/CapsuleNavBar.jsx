import { useState, useRef, useEffect } from 'react'
import { Link, useLocation } from 'wouter'
import { useAuth } from '../AuthContext'
import { useTheme } from '../theme'
import { studyApi } from '../services/studyApi'
import Avatar from './Avatar'
import { GroveIcon } from './GroveLogo'
import {
  Settings,
  User,
  LogOut,
  Download,
  ChevronDown,
  Sun,
  Moon,
  House,
  CalendarDays,
  BriefcaseBusiness,
  Timer,
} from 'lucide-react'

export default function CapsuleNavBar() {
  const { user, logout } = useAuth()
  const { theme, toggleTheme } = useTheme()
  const [location] = useLocation()
  const [menuOpen, setMenuOpen] = useState(false)
  const [navOpen, setNavOpen] = useState(true)
  const menuRef = useRef(null)

  const userEmail = user?.email || 'student@grove.study'
  const userName = user?.username || user?.displayName || userEmail.split('@')[0] || 'Student'
  // Close dropdown when clicking outside
  useEffect(() => {
    function handleClickOutside(e) {
      if (menuRef.current && !menuRef.current.contains(e.target)) {
        setMenuOpen(false)
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [])

  const navLinks = [
    { href: '/', label: 'Planner', Icon: House },
    { href: '/calendar', label: 'Calendar', Icon: CalendarDays },
    { href: '/career', label: 'Career', Icon: BriefcaseBusiness },
    { href: '/focus', label: 'Focus', Icon: Timer },
    { href: '/settings/profile', label: 'Settings', Icon: Settings },
  ]

  const isCurrent = (href) => {
    if (href === '/') return location === '/' || location === '/planner'
    if (href === '/calendar') return location.startsWith('/calendar') || location.startsWith('/tasks') || location.startsWith('/schedule')
    if (href === '/settings/profile') return location.startsWith('/settings')
    return location.startsWith(href)
  }

  return (
    <header className="capsule-nav-wrapper" role="banner">
      <nav className={`capsule-nav${navOpen ? '' : ' capsule-nav--collapsed'}`} aria-label="Main navigation">
        {/* Logo button — click to toggle the nav open/closed */}
        <button
          type="button"
          className={`capsule-emblem${navOpen ? '' : ' capsule-emblem--active'}`}
          onClick={() => setNavOpen(prev => !prev)}
          title={navOpen ? 'Collapse navigation' : 'Expand navigation'}
          aria-label={navOpen ? 'Collapse navigation' : 'Expand navigation'}
          aria-expanded={navOpen}
        >
          <GroveIcon className="capsule-mark" size={28} />
        </button>

        {/* Center navigation links — hidden when collapsed */}
        <ul className={`capsule-links${navOpen ? '' : ' capsule-links--hidden'}`} role="list" aria-hidden={!navOpen}>
          {navLinks.map(({ href, label, Icon }) => {
            const active = isCurrent(href)
            return (
              <li key={href} role="listitem">
                <Link
                  href={href}
                  className={`capsule-link ${active ? 'active' : ''}`}
                  aria-current={active ? 'page' : undefined}
                  tabIndex={navOpen ? undefined : -1}
                  title={label}
                >
                  {Icon && <Icon size={14} aria-hidden="true" />}
                  {label}
                </Link>
              </li>
            )
          })}
        </ul>

        {/* Right user pill chip — hidden when collapsed */}
        <div className={`capsule-user-container${navOpen ? '' : ' capsule-user-container--hidden'}`} ref={menuRef} aria-hidden={!navOpen}>
          <button
            type="button"
            className="capsule-theme-btn"
            onClick={() => {
              setMenuOpen(false)
              toggleTheme()
            }}
            aria-label={`Switch to ${theme === 'light' ? 'dark' : 'light'} tone`}
            title={`Switch to ${theme === 'light' ? 'dark' : 'light'} tone`}
          >
            {theme === 'light' ? <Moon size={15} /> : <Sun size={15} />}
          </button>

          <button
            type="button"
            className="capsule-user-pill"
            onClick={() => setMenuOpen(prev => !prev)}
            aria-expanded={menuOpen}
            aria-haspopup="true"
            aria-label={`User menu for ${userName}`}
            title={`${userName} (${userEmail})`}
          >
            <Avatar user={user} size={26} className="capsule-avatar" />
            <span className="capsule-user-name">{userName}</span>
            <ChevronDown size={14} className={`capsule-chevron ${menuOpen ? 'rotated' : ''}`} />
          </button>

          {/* Quiet menu dropdown */}
          {menuOpen && (
            <div className="capsule-menu-dropdown" role="menu">
              <div className="menu-header">
                {/* Larger avatar with camera overlay — links to Profile settings */}
                <Link
                  href="/settings/profile"
                  className="menu-avatar-link"
                  onClick={() => setMenuOpen(false)}
                  title="Edit profile photo"
                >
                  <div className="menu-avatar-wrap">
                    <Avatar user={user} size={52} />
                    <span className="menu-avatar-cam" aria-hidden="true">
                      <svg width={12} height={12} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/>
                        <circle cx="12" cy="13" r="4"/>
                      </svg>
                    </span>
                  </div>
                </Link>
                <div className="menu-identity">
                  <span className="menu-name">{userName}</span>
                  <span className="menu-sub">{userEmail}</span>
                </div>
              </div>
              <div className="menu-divider" />
              <Link
                href="/settings/profile"
                className="menu-item"
                role="menuitem"
                onClick={() => setMenuOpen(false)}
              >
                <Settings size={15} />
                <span>Profile & preferences</span>
              </Link>
              <Link
                href="/settings/voice"
                className="menu-item"
                role="menuitem"
                onClick={() => setMenuOpen(false)}
              >
                <User size={15} />
                <span>Voice settings</span>
              </Link>
              <button
                type="button"
                className="menu-item"
                role="menuitem"
                onClick={() => {
                  setMenuOpen(false)
                  if (user?.uid || user?.id) {
                    studyApi.exportData(user.uid || user.id)
                  }
                }}
              >
                <Download size={15} />
                <span>Export My Data</span>
              </button>
              <div className="menu-divider" />
              <button
                type="button"
                className="menu-item menu-signout"
                role="menuitem"
                onClick={() => {
                  setMenuOpen(false)
                  logout()
                }}
              >
                <LogOut size={15} />
                <span>Sign Out</span>
              </button>
            </div>
          )}
        </div>
      </nav>
    </header>
  )
}
