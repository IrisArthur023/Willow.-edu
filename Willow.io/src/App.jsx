import { useState } from 'react'
import { useAuth } from './AuthContext'
import { auth } from './Auth/firebase'
import { signOut } from 'firebase/auth'
import FocusView from './views/FocusView'
import NotesView from './views/NotesView'
import ResearchView from './views/ResearchView'
import PodsView from './views/PodsView'
import { Timer, NotebookPen, BookOpen, Users, LogOut, ChevronRight } from 'lucide-react'

const TABS = [
  { id: 'focus', label: 'Focus', Icon: Timer },
  { id: 'notes', label: 'Notes', Icon: NotebookPen },
  { id: 'research', label: 'Research', Icon: BookOpen },
  { id: 'pods', label: 'Pods', Icon: Users },
]

export default function Shell() {
  const { user } = useAuth()
  const [active, setActive] = useState('focus')
  const [collapsed, setCollapsed] = useState(false)

  return (
    <div className={`shell ${collapsed ? 'nav-collapsed' : ''}`}>
      {/* Sidebar nav */}
      <nav className="sidebar" aria-label="Main navigation">
        <div className="sidebar-top">
          <div className="sidebar-brand">
            <WillowMark />
            {!collapsed && <span className="brand-name">Willow</span>}
          </div>
          <button
            className="collapse-btn"
            onClick={() => setCollapsed(v => !v)}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            <ChevronRight size={16} className={collapsed ? '' : 'rotated'} />
          </button>
        </div>

        <ul className="nav-list" role="tablist" aria-label="App sections">
          {TABS.map(({ id, label, Icon }) => (
            <li key={id} role="presentation">
              <button
                role="tab"
                id={`tab-${id}`}
                aria-selected={active === id}
                aria-controls={`panel-${id}`}
                className={`nav-item ${active === id ? 'active' : ''}`}
                onClick={() => setActive(id)}
                title={collapsed ? label : undefined}
              >
                <Icon size={18} className="nav-icon" />
                {!collapsed && <span className="nav-label">{label}</span>}
                {!collapsed && active === id && <span className="nav-pip" aria-hidden="true" />}
              </button>
            </li>
          ))}
        </ul>

        <div className="sidebar-bottom">
          {!collapsed && user && (
            <div className="user-chip">
              <div className="user-avatar">
                {user.photoURL
                  ? <img src={user.photoURL} alt="" referrerPolicy="no-referrer" />
                  : <span>{(user.displayName || user.email || 'W')[0].toUpperCase()}</span>
                }
              </div>
              <div className="user-info">
                <span className="user-name">{user.displayName || 'Student'}</span>
                <span className="user-email">{user.email}</span>
              </div>
            </div>
          )}
          <button
            className="nav-item signout-btn"
            onClick={() => signOut(auth)}
            title="Sign out"
            aria-label="Sign out"
          >
            <LogOut size={16} />
            {!collapsed && <span className="nav-label">Sign out</span>}
          </button>
        </div>
      </nav>

      {/* Main panel */}
      <main className="main-panel" id={`panel-${active}`} role="tabpanel" aria-labelledby={`tab-${active}`}>
        {active === 'focus' && <FocusView />}
        {active === 'notes' && <NotesView />}
        {active === 'research' && <ResearchView />}
        {active === 'pods' && <PodsView />}
      </main>
    </div>
  )
}

function WillowMark() {
  return (
    <svg className="w-mark" xmlns="http://www.w3.org/2000/svg" viewBox="124 190 490 356" aria-hidden="true">
      <defs>
        <path id="slab-s" d="M188 210 L331 407 C340 420 344 436 340 452 C338 459 335 465 331 470 L301 520 Q298 526 294 520 L160 326 C150 312 144 298 146 282 C148 268 154 258 162 248 Z" />
      </defs>
      <g fill="currentColor">
        <use href="#slab-s" />
        <use href="#slab-s" x="169" />
        <path d="M546 210 L585 262 C594 274 594 296 585 308 L548 365 Q546 368 544 365 L506 310 C497 297 497 275 507 262 Z" />
      </g>
    </svg>
  )
}
