import { useState, useRef, useEffect } from 'react'
import { Link, useLocation } from 'wouter'
import { useAuth } from '../AuthContext'
import { useTheme } from '../theme'
import { studyApi } from '../services/studyApi'
import Avatar from './Avatar'
import {
  Settings,
  User,
  LogOut,
  Download,
  ChevronDown,
  Sun,
  Moon,
} from 'lucide-react'

// SVG nav icons (no external icon lib needed for nav links)
const IconLayoutDashboard = ({ size = 14 }) => (
  <svg viewBox="0 0 24 24" width={size} height={size} stroke="currentColor" strokeWidth="2" fill="none" strokeLinecap="round" strokeLinejoin="round">
    <rect x="3" y="3" width="7" height="7" />
    <rect x="14" y="3" width="7" height="7" />
    <rect x="3" y="14" width="7" height="7" />
    <rect x="14" y="14" width="7" height="7" />
  </svg>
)

const IconPen = ({ size = 14 }) => (
  <svg viewBox="0 0 24 24" width={size} height={size} stroke="currentColor" strokeWidth="2" fill="none" strokeLinecap="round" strokeLinejoin="round">
    <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
    <polyline points="14 2 14 8 20 8" />
    <line x1="16" y1="13" x2="8" y2="13" />
    <line x1="16" y1="17" x2="8" y2="17" />
    <polyline points="10 9 9 9 8 9" />
  </svg>
)

export default function CapsuleNavBar() {
  const { user, logout } = useAuth()
  const { theme, toggleTheme } = useTheme()
  const [location] = useLocation()
  const [menuOpen, setMenuOpen] = useState(false)
  const [navOpen, setNavOpen] = useState(true)
  const menuRef = useRef(null)

  const userEmail = user?.email || 'student@willow.edu'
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
    { href: '/calendar', label: 'Planner', Icon: IconLayoutDashboard },
    { href: '/notes',    label: 'Notes',   Icon: IconPen },
  ]

  const isCurrent = (href) => {
    if (href === '/calendar') {
      return location.startsWith('/calendar') || location.startsWith('/tasks') || location.startsWith('/planner') || location === '/'
    }
    if (href === '/notes') {
      return location.startsWith('/notes') || location.startsWith('/journal')
    }
    return location.startsWith(href)
  }

  if (location.startsWith('/schedule')) {
    return null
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
          <svg className="capsule-mark" xmlns="http://www.w3.org/2000/svg" viewBox="124 190 490 356" aria-hidden="true">
            <defs>
              <path id="slab-c" d="M188 210 L331 407 C340 420 344 436 340 452 C338 459 335 465 331 470 L301 520 Q298 526 294 520 L160 326 C150 312 144 298 146 282 C148 268 154 258 162 248 Z" />
            </defs>
            <g fill="currentColor">
              <use href="#slab-c" />
              <use href="#slab-c" x="169" />
              <path d="M546 210 L585 262 C594 274 594 296 585 308 L548 365 Q546 368 544 365 L506 310 C497 297 497 275 507 262 Z" />
            </g>
          </svg>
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
                <Avatar user={user} size={38} />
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
