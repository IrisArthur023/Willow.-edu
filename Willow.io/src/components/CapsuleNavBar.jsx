import { useState, useRef, useEffect } from 'react'
import { Link, useLocation } from 'wouter'
import { useAuth } from '../AuthContext'
import { useTheme } from '../theme'
import { studyApi } from '../services/studyApi'
import Avatar from './Avatar'
import { GroveIcon } from './GroveLogo'
import {
  Settings,
  LifeBuoy,
  LogOut,
  Download,
  ChevronDown,
  Sun,
  Moon,
  House,
  CalendarDays,
  Grid2X2,
  X,
  ExternalLink,
  ArrowUpRight,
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

export default function CapsuleNavBar() {
  const { user, logout } = useAuth()
  const { theme, toggleTheme } = useTheme()
  const [location] = useLocation()
  const [menuOpen, setMenuOpen] = useState(false)
  const [navOpen, setNavOpen] = useState(true)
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
    { href: '/', label: 'Planner', Icon: House },
    { href: '/calendar', label: 'Calendar', Icon: CalendarDays },
    { href: '/settings/profile', label: 'Settings', Icon: Settings },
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
                  onClick={() => setAppsOpen(false)}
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
          <li role="listitem">
            <button type="button" className={`capsule-link${appsOpen ? ' active' : ''}`} onClick={() => { setMenuOpen(false); setAppsOpen(true) }} aria-expanded={appsOpen} aria-haspopup="dialog" tabIndex={navOpen ? undefined : -1} title="Apps">
              <Grid2X2 size={14} aria-hidden="true" /> Apps
            </button>
          </li>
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
