import { useState, useRef, useEffect } from 'react'
import { Link, useLocation } from 'wouter'
import { useAuth } from '../AuthContext'
import { studyApi } from '../services/studyApi'
import { useTheme } from '../theme'
import Avatar from './Avatar'
import {
  Settings,
  LifeBuoy,
  LogOut,
  Download,
  House,
  CalendarDays,
  BookOpen,
  Compass,
  FolderKanban,
  EyeOff,
  SunMoon,
  X,
  ExternalLink,
  ArrowUpRight,
  UserRound,
  Grid2X2,
} from 'lucide-react'
import {
  SiGmail,
  SiGoogledocs,
  SiGoogledrive,
  SiGooglemeet,
  SiGooglesheets,
  SiGoogleslides,
  SiNotion,
  SiQuizlet,
  SiZoom,
} from '@icons-pack/react-simple-icons'

export default function CapsuleNavBar({ focusMode = false, onToggleFocusMode } = {}) {
  const { user, logout } = useAuth()
  const { theme, resolvedTheme, toggleTheme } = useTheme()
  const [location] = useLocation()
  const [menuOpen, setMenuOpen] = useState(false)
  const [appsOpen, setAppsOpen] = useState(false)
  const [meetingLink, setMeetingLink] = useState('')
  const [meetingError, setMeetingError] = useState('')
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

  useEffect(() => {
    if (!appsOpen) return undefined
    function closeOnEscape(event) {
      if (event.key === 'Escape') setAppsOpen(false)
    }
    document.addEventListener('keydown', closeOnEscape)
    return () => document.removeEventListener('keydown', closeOnEscape)
  }, [appsOpen])

  function joinMeet(event) {
    event.preventDefault()
    setMeetingError('')
    try {
      const url = new URL(meetingLink.trim())
      if (url.protocol !== 'https:' || url.hostname.toLowerCase() !== 'meet.google.com') throw new Error()
      window.open(url.href, '_blank', 'noopener,noreferrer')
    } catch {
      setMeetingError('Enter a valid Google Meet link, such as https://meet.google.com/abc-defg-hij.')
    }
  }

  const navLinks = [
    { href: '/', label: 'Home', Icon: House },
    { href: '/encyclopedia', label: 'Research', Icon: Compass },
    { href: '/calendar', label: 'Calendar', Icon: CalendarDays },
    { href: '/projects', label: 'Projects', Icon: FolderKanban },
    { href: '/study', label: 'Study', Icon: BookOpen },
  ]

  const googleApps = [
    { name: 'Docs', Icon: SiGoogledocs, href: 'https://docs.google.com/document/u/0/' },
    { name: 'Sheets', Icon: SiGooglesheets, mcp: true },
    { name: 'Slides', Icon: SiGoogleslides, href: 'https://docs.google.com/presentation/u/0/' },
    { name: 'Drive', Icon: SiGoogledrive, href: '/notes', badge: 'Notes', separateWindow: true },
    { name: 'Meet', Icon: SiGooglemeet, meet: true },
    { name: 'Gmail', Icon: SiGmail, mcp: true },
  ]
  const otherApps = [
    { name: 'Notion', domain: 'Meeting notes & transcripts', href: '/notion', internal: true, Icon: SiNotion },
    { name: 'Quizlet', domain: 'quizlet.com', href: 'https://quizlet.com/', Icon: SiQuizlet },
    { name: 'Zoom', domain: 'zoom.us', href: 'https://zoom.us/', Icon: SiZoom },
  ]

  const isCurrent = (href) => {
    if (href === '/') return location === '/' || location === '/planner'
    if (href === '/calendar') return location.startsWith('/calendar') || location.startsWith('/tasks') || location.startsWith('/schedule')
    if (href === '/settings/profile') return location.startsWith('/settings/profile')
    return location.startsWith(href)
  }

  return (
    <header className="capsule-nav-wrapper" role="banner">
      <nav className="capsule-nav capsule-nav--bottom capsule-nav--six" aria-label="Main navigation">
        <svg className="capsule-nav-surface" viewBox="0 0 560 124" preserveAspectRatio="none" aria-hidden="true">
          <path d="M25 1 H175 C198 1 199 24 233 24 C267 24 268 1 291 1 H535 Q559 1 559 25 V99 Q559 123 535 123 H25 Q1 123 1 99 V25 Q1 1 25 1 Z" fill="var(--surface)" stroke="var(--border)" strokeWidth="2" />
        </svg>
        <ul className="capsule-links" role="list">
          {navLinks.map(({ href, label, Icon }) => {
            const active = isCurrent(href)
            return (
              <li key={href} role="listitem" className={href === '/calendar' ? 'capsule-nav-calendar-slot' : undefined}>
                <Link
                  href={href}
                  className={`capsule-link${active ? ' active' : ''}${href === '/calendar' ? ' capsule-link--calendar' : ''}`}
                  onClick={() => setAppsOpen(false)}
                  aria-current={active ? 'page' : undefined}
                  title={label}
                >
                  {Icon && <Icon size={18} aria-hidden="true" />}
                  <span>{label}</span>
                </Link>
              </li>
            )
          })}
        </ul>
        <span className="capsule-home-indicator" aria-hidden="true" />

        <div className="capsule-user-container capsule-profile-slot" ref={menuRef}>
          <button
            type="button"
            className={`capsule-link capsule-profile-trigger${isCurrent('/settings/profile') ? ' active' : ''}`}
            onClick={() => setMenuOpen(prev => !prev)}
            aria-expanded={menuOpen}
            aria-haspopup="true"
            aria-current={isCurrent('/settings/profile') ? 'page' : undefined}
            aria-label={`User menu for ${userName}`}
            title={`${userName} (${userEmail})`}
          >
            <UserRound size={18} aria-hidden="true" />
            <span>Profile</span>
          </button>

          {/* Quiet menu dropdown */}
          {menuOpen && (
            <div className="capsule-menu-dropdown" role="menu">
              <div className="menu-header">
                {/* Larger avatar with camera overlay - links to Profile settings */}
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
                aria-current={isCurrent('/settings/profile') ? 'page' : undefined}
              >
                <Settings size={15} />
                <span>Profile & preferences</span>
              </Link>
              <Link href="/settings" className="menu-item" role="menuitem" onClick={() => setMenuOpen(false)}>
                <Settings size={15} />
                <span>Settings</span>
              </Link>
              <button
                type="button"
                className="menu-item"
                role="menuitem"
                onClick={() => { setMenuOpen(false); setAppsOpen(true) }}
              >
                <Grid2X2 size={15} />
                <span>Apps</span>
              </button>
              <button
                type="button"
                className="menu-item"
                role="menuitem"
                onClick={() => toggleTheme()}
              >
                <SunMoon size={15} />
                <span>Theme: {theme === 'auto' ? `Auto (${resolvedTheme === 'dark' ? 'Night' : 'Day'})` : theme}</span>
              </button>
              {onToggleFocusMode && (
                <button
                  type="button"
                  className="menu-item"
                  role="menuitem"
                  onClick={() => { setMenuOpen(false); onToggleFocusMode() }}
                >
                  <EyeOff size={15} />
                  <span>{focusMode ? 'Exit focus mode' : 'Focus mode'}</span>
                </button>
              )}
              <Link
                href="/settings/support"
                className="menu-item"
                role="menuitem"
                onClick={() => setMenuOpen(false)}
              >
                <LifeBuoy size={15} />
                <span>Contact support</span>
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
      {appsOpen && (
        <div className="apps-drawer-backdrop" onMouseDown={event => { if (event.target === event.currentTarget) setAppsOpen(false) }}>
          <aside className="apps-drawer" role="dialog" aria-modal="true" aria-labelledby="apps-drawer-title">
            <header className="apps-drawer-header">
              <h2 id="apps-drawer-title">Your apps</h2>
              <button type="button" className="apps-drawer-close" onClick={() => setAppsOpen(false)} aria-label="Close apps"><X size={22} /></button>
            </header>

            <section className="apps-drawer-section">
              <h3>Google</h3>
              <div className="apps-google-grid">
                {googleApps.map(({ name, Icon, href, mcp, meet, badge, separateWindow }) => {
                  const tag = badge || (mcp ? 'MCP' : '')
                  const contents = <><Icon size={27} aria-hidden="true" /><span>{name}</span>{tag && <small>{tag}</small>}</>
                  if (separateWindow && href) {
                    return (
                      <a
                        className="apps-google-tile"
                        href={href}
                        target="_blank"
                        rel="noreferrer"
                        key={name}
                        aria-label={`${name}, open saved documents in a separate read-only Notes window`}
                        onClick={event => {
                          event.preventDefault()
                          setAppsOpen(false)
                          const popup = window.open(href, 'willow-notes', 'noopener,noreferrer,width=1080,height=760')
                          if (!popup) window.open(href, '_blank', 'noopener,noreferrer')
                        }}
                      >
                        {contents}
                        <ExternalLink className="apps-tile-external" size={13} aria-hidden="true" />
                      </a>
                    )
                  }
                  if (href) return <a className="apps-google-tile" href={href} target="_blank" rel="noreferrer" key={name}>{contents}<ExternalLink className="apps-tile-external" size={13} aria-hidden="true" /></a>
                  if (meet) return <a className="apps-google-tile" href="#apps-meet" key={name} onClick={event => { event.preventDefault(); document.getElementById('apps-meet-link')?.focus() }}>{contents}</a>
                  return <div className="apps-google-tile apps-google-tile--mcp" key={name} aria-label={`${name}, MCP connection required`}>{contents}</div>
                })}
              </div>
              <p className="apps-mcp-note">Drive opens your saved documents in a separate read-only Notes window. Sheets and Gmail MCP access is not connected to Grove yet.</p>
            </section>

            <section className="apps-drawer-section apps-meet-section" id="apps-meet">
              <h3>Join a Google Meet</h3>
              <p className="apps-meet-hint">Meet opens in a new tab after you enter the link.</p>
              <form className="apps-meet-form" onSubmit={joinMeet}>
                <label htmlFor="apps-meet-link">Meeting link</label>
                <div className="apps-meet-input-row">
                  <input id="apps-meet-link" type="url" value={meetingLink} onChange={event => setMeetingLink(event.target.value)} placeholder="https://meet.google.com/..." />
                  <button type="submit">Join</button>
                </div>
                {meetingError && <p role="alert" className="apps-meet-error">{meetingError}</p>}
              </form>
            </section>

            <section className="apps-drawer-section">
              <h3>Linked apps</h3>
              <div className="apps-linked-list">
                {otherApps.map(({ name, domain, href, internal, Icon }) => {
                  const identity = (
                    <span className="apps-linked-identity">
                      {Icon && <Icon size={22} aria-hidden="true" />}
                      <span>{name}<small>{domain}</small></span>
                    </span>
                  )
                  return internal ? (
                    <Link href={href} key={name} onClick={() => setAppsOpen(false)} aria-label={`Open ${name}`}>
                      {identity}
                      <ArrowUpRight size={18} aria-hidden="true" />
                    </Link>
                  ) : (
                    <a href={href} target="_blank" rel="noreferrer" key={name}>
                      {identity}
                      <ArrowUpRight size={18} aria-hidden="true" />
                    </a>
                  )
                })}
              </div>
            </section>
          </aside>
        </div>
      )}
    </header>
  )
}
