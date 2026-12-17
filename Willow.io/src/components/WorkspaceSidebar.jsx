import { useState } from 'react'
import { Link, useLocation } from 'wouter'
import {
  BookOpen,
  CalendarDays,
  ChevronDown,
  ChevronRight,
  Compass,
  EyeOff,
  FileText,
  FolderKanban,
  Home,
  Layers,
  PanelLeftClose,
  PanelLeftOpen,
  Settings,
  SunMoon,
  User,
} from 'lucide-react'
import { useAuth } from '../AuthContext'
import { useTheme } from '../theme'
import './WorkspaceSidebar.css'

const PRIMARY_MODES = [
  { href: '/', label: 'Home', Icon: Home },
  { href: '/calendar', label: 'Calendar', Icon: CalendarDays },
  { href: '/encyclopedia', label: 'Research', Icon: Compass },
  { href: '/projects', label: 'Projects', Icon: FolderKanban },
  { href: '/study', label: 'Study', Icon: BookOpen },
  { href: '/settings/profile', label: 'Profile', Icon: User },
  { href: '/settings', label: 'Settings', Icon: Settings },
]

const SIDEBAR_GROUPS = [
  {
    id: 'courses',
    label: 'Courses',
    items: [
      { label: 'Full-stack', href: '/study?course=fullstack', dot: 'study' },
      { label: 'Backend', href: '/encyclopedia?q=Backend%20fundamentals', dot: 'study' },
      { label: 'React', href: '/study?course=react', dot: 'study' },
    ],
  },
  {
    id: 'projects',
    label: 'Projects',
    items: [
      { label: 'Portfolio site & report', href: '/projects', dot: 'project' },
    ],
  },
  {
    id: 'folders',
    label: 'Note folders',
    items: [
      { label: 'Backend fundamentals', href: '/notes', dot: 'muted' },
      { label: 'Meeting notes', href: '/notion', dot: 'muted' },
    ],
  },
]

function themeBadgeLabel(theme, resolvedTheme) {
  if (theme === 'auto') return `Auto (${resolvedTheme === 'dark' ? 'Night' : 'Day'})`
  if (theme === 'light') return 'Day'
  if (theme === 'dark') return 'Night'
  return theme.charAt(0).toUpperCase() + theme.slice(1)
}

export default function WorkspaceSidebar({
  collapsed = false,
  onToggleCollapse,
  focusMode = false,
  onToggleFocusMode,
}) {
  const [location] = useLocation()
  const { user } = useAuth()
  const { theme, resolvedTheme, toggleTheme } = useTheme()
  const [openGroups, setOpenGroups] = useState({ courses: true, projects: true, folders: false })

  const displayName = user?.displayName || 'Ama'
  const initials = displayName.trim().slice(0, 1).toUpperCase() || 'A'

  const isActive = (href) => {
    if (href === '/') return location === '/'
    if (href === '/settings') return location === '/settings' || (location.startsWith('/settings/') && location !== '/settings/profile')
    if (href === '/encyclopedia') return location.startsWith('/encyclopedia') || location.startsWith('/research')
    return location.startsWith(href)
  }

  const toggleGroup = (id) => {
    setOpenGroups((prev) => ({ ...prev, [id]: !prev[id] }))
  }

  return (
    <aside
      className={`workspace-sidebar${collapsed ? ' is-collapsed' : ''}`}
      aria-label="Workspace navigation"
    >
      <div className="workspace-sidebar__brand-wrap">
        <Link href="/" className="workspace-sidebar__brand" title="Willow · Personal workspace">
          <span className="workspace-sidebar__logo" aria-hidden="true">
            <Layers size={18} />
          </span>
          {!collapsed && (
            <span className="workspace-sidebar__brand-text">
              <strong>Willow</strong>
              <span>Personal workspace</span>
            </span>
          )}
        </Link>
      </div>

      <nav className="workspace-sidebar__nav" aria-label="Workspace modes">
        <ul className="workspace-sidebar__list" role="list">
          {PRIMARY_MODES.map(({ href, label, Icon }) => {
            const active = isActive(href)
            return (
              <li key={href}>
                <Link
                  href={href}
                  className={`workspace-sidebar__item${active ? ' is-active' : ''}`}
                  aria-current={active ? 'page' : undefined}
                  title={collapsed ? label : undefined}
                >
                  <Icon size={17} aria-hidden="true" />
                  {!collapsed && <span>{label}</span>}
                </Link>
              </li>
            )
          })}
        </ul>
      </nav>

      {!collapsed && (
        <div className="workspace-sidebar__hierarchy" aria-label="Workspace hierarchy">
          {SIDEBAR_GROUPS.map((group) => {
            const expanded = Boolean(openGroups[group.id])
            return (
              <div key={group.id} className="workspace-sidebar__group">
                <button
                  type="button"
                  className="workspace-sidebar__group-toggle"
                  onClick={() => toggleGroup(group.id)}
                  aria-expanded={expanded}
                >
                  {expanded ? <ChevronDown size={13} aria-hidden="true" /> : <ChevronRight size={13} aria-hidden="true" />}
                  <span>{group.label}</span>
                </button>
                {expanded && (
                  <ul className="workspace-sidebar__sublist" role="list">
                    {group.items.map((item) => (
                      <li key={item.label}>
                        <Link href={item.href} className="workspace-sidebar__subitem">
                          <span className={`workspace-sidebar__dot is-${item.dot}`} aria-hidden="true" />
                          <span>{item.label}</span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )
          })}
          <Link href="/notes" className="workspace-sidebar__quick-notes">
            <FileText size={14} aria-hidden="true" />
            <span>Open Notes & Drive</span>
          </Link>
        </div>
      )}

      <div className="workspace-sidebar__footer">
        <button
          type="button"
          className={`workspace-sidebar__control${focusMode ? ' is-active' : ''}`}
          onClick={onToggleFocusMode}
          title={collapsed ? 'Toggle focus mode' : undefined}
        >
          <EyeOff size={15} aria-hidden="true" />
          {!collapsed && <span>{focusMode ? 'Exit focus' : 'Focus mode'}</span>}
        </button>

        <button
          type="button"
          className="workspace-sidebar__control"
          onClick={toggleTheme}
          title={`Switch theme (${themeBadgeLabel(theme, resolvedTheme)})`}
        >
          <SunMoon size={15} aria-hidden="true" />
          {!collapsed && <span>{themeBadgeLabel(theme, resolvedTheme)}</span>}
        </button>

        <button
          type="button"
          className="workspace-sidebar__control"
          onClick={onToggleCollapse}
          aria-expanded={!collapsed}
          title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
        >
          {collapsed ? <PanelLeftOpen size={15} aria-hidden="true" /> : <PanelLeftClose size={15} aria-hidden="true" />}
          {!collapsed && <span>Collapse</span>}
        </button>

        <Link href="/settings/profile" className="workspace-sidebar__profile" title={`${displayName} · Student`}>
          <span className="workspace-sidebar__avatar" aria-hidden="true">{initials}</span>
          {!collapsed && (
            <span className="workspace-sidebar__profile-text">
              <strong>{displayName}</strong>
              <span>Student</span>
            </span>
          )}
        </Link>
      </div>
    </aside>
  )
}
