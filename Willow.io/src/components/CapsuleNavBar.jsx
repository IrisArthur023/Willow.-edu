import React, { useState, useRef, useEffect } from 'react'
import { Link, useLocation } from 'wouter'
import { useAuth } from '../AuthContext'
import { studyApi } from '../services/studyApi'
import { 
  Settings, 
  User, 
  LogOut, 
  Download, 
  ChevronDown,
  Sparkles
} from 'lucide-react'

export default function CapsuleNavBar() {
  const { user, logout } = useAuth()
  const [location, setLocation] = useLocation()
  const [menuOpen, setMenuOpen] = useState(false)
  const [navOpen, setNavOpen] = useState(true)
  const menuRef = useRef(null)

  const userEmail = user?.email || 'student@willow.edu'
  const userInitial = (user?.displayName || user?.email || 'W')[0].toUpperCase()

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
    { href: '/focus', label: 'Focus' },
    { href: '/research', label: 'Learn' },
    { href: '/notes', label: 'Notes' },
    { href: '/pods', label: 'Pods' },
  ]

  const isCurrent = (href) => {
    if (href === '/focus' && (location === '/' || location === '/focus')) return true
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
          {navLinks.map(({ href, label }) => {
            const active = isCurrent(href)
            return (
              <li key={href} role="listitem">
                <Link
                  href={href}
                  className={`capsule-link ${active ? 'active' : ''}`}
                  aria-current={active ? 'page' : undefined}
                  tabIndex={navOpen ? undefined : -1}
                >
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
            className="capsule-user-pill"
            onClick={() => setMenuOpen(prev => !prev)}
            aria-expanded={menuOpen}
            aria-haspopup="true"
            aria-label={`User menu for ${userEmail}`}
            title={userEmail}
          >
            <span className="capsule-user-email">{userEmail}</span>
            <ChevronDown size={14} className={`capsule-chevron ${menuOpen ? 'rotated' : ''}`} />
          </button>

          {/* Quiet menu dropdown */}
          {menuOpen && (
            <div className="capsule-menu-dropdown" role="menu">
              <div className="menu-header">
                <span className="menu-name">{user?.displayName || 'Student'}</span>
                <span className="menu-sub">{userEmail}</span>
              </div>
              <div className="menu-divider" />
              <Link
                href="/settings"
                className="menu-item"
                role="menuitem"
                onClick={() => setMenuOpen(false)}
              >
                <Settings size={15} />
                <span>Study & Budget Settings</span>
              </Link>
              <Link
                href="/settings/voice"
                className="menu-item"
                role="menuitem"
                onClick={() => setMenuOpen(false)}
              >
                <User size={15} />
                <span>Voice & Account</span>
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
