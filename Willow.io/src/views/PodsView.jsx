import React, { useState, useEffect } from 'react'
import { Link, useRoute, useLocation } from 'wouter'
import { useAuth } from '../AuthContext'
import { studyApi } from '../services/studyApi'
import { 
  Users, 
  Plus, 
  Trash2, 
  BookOpen, 
  Clock, 
  Lock, 
  Globe, 
  Flame, 
  Trophy, 
  Calendar, 
  LogOut, 
  Copy, 
  Check, 
  AlertTriangle,
  CreditCard,
  Sparkles
} from 'lucide-react'

// Admin settings for pricing & streak rules
const PRO_PLAN_PRICE = 15 // $15 / month
const UI_FAMILY_PRICE = PRO_PLAN_PRICE * 3 // $45 / month
const MEMBER_SHARE = (UI_FAMILY_PRICE / 15).toFixed(2) // $3.00 / month

export default function PodsView() {
  const { user } = useAuth()
  const [location, setLocation] = useLocation()
  const [matchJoin, paramsJoin] = useRoute('/pods/join/:code')
  const [matchPod, paramsPod] = useRoute('/pods/:podId')
  const isLeaderboard = location === '/pods/leaderboard'
  const isNew = location === '/pods/new'

  const [pods, setPods] = useState([])
  const [activePodId, setActivePodId] = useState(null)
  const [leaderboard, setLeaderboard] = useState([])
  const [loading, setLoading] = useState(true)

  // Creation state
  const [showCreate, setShowCreate] = useState(isNew)
  const [newName, setNewName] = useState('')
  const [newDesc, setNewDesc] = useState('')
  const [newPrivate, setNewPrivate] = useState(false)
  const [copiedCode, setCopiedCode] = useState(false)

  // Join state
  const [joinCode, setJoinCode] = useState(paramsJoin?.code || '')
  const [joinError, setJoinError] = useState('')
  const [joining, setJoining] = useState(false)

  const userId = user?.uid || user?.id
  const userEmail = user?.email || ''
  const userName = user?.displayName || userEmail.split('@')[0] || 'Student'

  const loadPods = async () => {
    if (!userId) return
    const [list, board] = await Promise.all([
      studyApi.getPods(userId),
      studyApi.getLeaderboard(userId)
    ])
    setPods(list || [])
    setLeaderboard(board || [])
    if (list?.length && !activePodId) {
      if (paramsPod?.podId) {
        setActivePodId(paramsPod.podId)
      } else {
        setActivePodId(list[0].id)
      }
    }
    setLoading(false)
  }

  useEffect(() => {
    loadPods()
  }, [userId])

  useEffect(() => {
    if (paramsPod?.podId) {
      setActivePodId(paramsPod.podId)
    }
  }, [paramsPod?.podId])

  useEffect(() => {
    if (matchJoin && paramsJoin?.code) {
      setJoinCode(paramsJoin.code)
    }
  }, [matchJoin, paramsJoin?.code])

  async function handleCreatePod(e) {
    e.preventDefault()
    if (!newName.trim() || !userId) return
    const pod = await studyApi.createPod(userId, {
      name: newName.trim(),
      description: newDesc.trim(),
      isPrivate: newPrivate,
      userEmail,
      userName
    })
    setNewName('')
    setNewDesc('')
    setShowCreate(false)
    if (location === '/pods/new') setLocation('/pods')
    await loadPods()
    setActivePodId(pod.id)
  }

  async function handleJoinPod(e) {
    e.preventDefault()
    if (!joinCode.trim() || !userId) return
    setJoining(true)
    setJoinError('')
    try {
      const pod = await studyApi.joinPod(userId, joinCode.trim().toUpperCase(), {
        userEmail,
        userName
      })
      await loadPods()
      setActivePodId(pod.id)
      setLocation(`/pods/${pod.id}`)
    } catch (err) {
      setJoinError(err.message || 'Unable to join pod.')
    } finally {
      setJoining(false)
    }
  }

  async function handleLeavePod(podId) {
    if (!userId) return
    await studyApi.leavePod(userId, podId)
    await loadPods()
    setActivePodId(null)
  }

  function copyInviteCode(code) {
    navigator.clipboard.writeText(code)
    setCopiedCode(true)
    setTimeout(() => setCopiedCode(false), 2000)
  }

  const activePod = pods.find(p => p.id === activePodId) || pods[0]

  return (
    <div className="view pods-view">
      {/* Pods Sidebar */}
      <aside className="pods-sidebar">
        <div className="pods-sidebar-top">
          <h2>Study Pods</h2>
          <div className="pod-top-actions">
            <Link href="/pods/leaderboard" className={`btn-icon ${isLeaderboard ? 'active' : ''}`} title="Pod Leaderboard">
              <Trophy size={16} />
            </Link>
            <button
              type="button"
              className="btn-icon"
              onClick={() => setShowCreate(true)}
              title="Create Pod"
              aria-label="Create Pod"
            >
              <Plus size={16} />
            </button>
          </div>
        </div>

        {/* Pod List */}
        <ul className="pods-list" role="list">
          {pods.map(p => (
            <li
              key={p.id}
              className={`pod-item ${activePod?.id === p.id && !isLeaderboard ? 'active' : ''}`}
              onClick={() => {
                setActivePodId(p.id)
                setLocation(`/pods/${p.id}`)
              }}
              role="listitem"
            >
              <div className="pod-avatar-square">
                {(p.name || 'P')[0].toUpperCase()}
              </div>
              <div className="pod-info">
                <div className="pod-title-line">
                  <span className="pod-number">{p.podNumber}</span>
                  <span className="pod-name">{p.name}</span>
                </div>
                <div className="pod-meta">
                  <span>{p.members?.length || p.memberCount || 1}/15 members</span>
                  {p.isPrivate ? <Lock size={11} /> : <Globe size={11} />}
                </div>
              </div>
            </li>
          ))}

          {pods.length === 0 && !loading && (
            <li className="pods-empty">
              You are not in any pods yet. Create one or join with an invite code.
            </li>
          )}
        </ul>

        {/* Join box at bottom of sidebar */}
        <div className="sidebar-join-box">
          <form onSubmit={handleJoinPod} className="quick-join-form">
            <input
              className="join-input"
              value={joinCode}
              onChange={e => setJoinCode(e.target.value.toUpperCase())}
              placeholder="Invite code…"
              aria-label="Pod invite code"
            />
            <button type="submit" className="btn-join" disabled={joining || !joinCode.trim()}>
              Join
            </button>
          </form>
          {joinError && <span className="join-error">{joinError}</span>}
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="pod-detail-pane">
        {/* VIEW A: Leaderboard View */}
        {isLeaderboard ? (
          <div className="leaderboard-view">
            <div className="leaderboard-header">
              <div className="lead-title-row">
                <Trophy size={22} className="accent-icon" />
                <h1>Study Pods Leaderboard</h1>
              </div>
              <p className="lead-sub">
                Pods ranked by combined study consistency and points. Public pods only. High ranks unlock bonus streak protection.
              </p>
            </div>

            <div className="leaderboard-table-wrap">
              <table className="study-table leaderboard-table">
                <thead>
                  <tr>
                    <th>Rank</th>
                    <th>Pod</th>
                    <th>Members</th>
                    <th>Combined Points</th>
                    <th>Bonus</th>
                  </tr>
                </thead>
                <tbody>
                  {leaderboard.map(item => (
                    <tr key={item.podId} className={activePod?.id === item.podId ? 'highlight-row' : ''}>
                      <td className="rank-cell">
                        <span className={`rank-badge rank-${item.rank}`}>#{item.rank}</span>
                      </td>
                      <td>
                        <strong>{item.name}</strong>
                        <span className="table-sub-code">{item.podNumber}</span>
                      </td>
                      <td>{item.membersCount} students</td>
                      <td>
                        <span className="points-badge">{item.points} pts</span>
                      </td>
                      <td>
                        {item.bonusStreak > 0 ? (
                          <span className="bonus-pill">
                            <Flame size={12} /> +{item.bonusStreak}d streak shield
                          </span>
                        ) : '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        ) : activePod ? (
          /* VIEW B: Selected Pod Details */
          <div className="pod-overview">
            <div className="pod-header">
              <div>
                <div className="pod-badge-row">
                  <span className="pod-id-tag">{activePod.podNumber}</span>
                  <span className="privacy-chip">
                    {activePod.isPrivate ? <><Lock size={12} /> Private</> : <><Globe size={12} /> Public Leaderboard</>}
                  </span>
                  <span className="members-cap-chip">
                    <Users size={12} /> {activePod.members?.length || 1} / 15 members
                  </span>
                </div>
                <h1 className="pod-heading">{activePod.name}</h1>
                {activePod.description && <p className="pod-desc">{activePod.description}</p>}
              </div>

              <div className="pod-header-actions">
                <div className="invite-box">
                  <span className="invite-label">Invite code:</span>
                  <strong className="code-text">{activePod.inviteCode}</strong>
                  <button
                    type="button"
                    className="copy-btn"
                    onClick={() => copyInviteCode(activePod.inviteCode)}
                    title="Copy invite code"
                  >
                    {copiedCode ? <Check size={14} /> : <Copy size={14} />}
                  </button>
                </div>

                <button
                  type="button"
                  className="btn-danger-outline btn-leave"
                  onClick={() => handleLeavePod(activePod.id)}
                  title="Leave this pod"
                >
                  <LogOut size={14} /> Leave
                </button>
              </div>
            </div>

            {/* U & I Family Plan Card */}
            <div className="family-plan-banner">
              <div className="plan-icon-wrap">
                <CreditCard size={20} className="accent-icon" />
              </div>
              <div className="plan-details">
                <div className="plan-title-row">
                  <strong>U & I Family Plan Activated</strong>
                  <span className="plan-calc-chip">Cost: 3× Pro (${UI_FAMILY_PRICE}/mo)</span>
                </div>
                <p>
                  As an equal pod member, you pay <strong>1/15th of the total plan price</strong>.
                  If a member leaves, your price smoothly resets to standard Pro at the next billing date.
                </p>
              </div>
              <div className="your-share-box">
                <span className="share-label">Your share</span>
                <span className="share-price">${MEMBER_SHARE}<small>/mo</small></span>
              </div>
            </div>

            {/* Pod Rules & Penalty Transparency Banner */}
            <div className="streak-rule-banner">
              <Flame size={18} className="warn-icon" />
              <div className="rule-text">
                <strong>Accountability & Streak Protection Rule:</strong>
                <p>
                  Every member has <strong>1 grace skip per week</strong>. If a member misses a scheduled weekly discussion after using their grace skip, their paired study partner incurs a streak penalty. Be kind and show up for each other.
                </p>
              </div>
            </div>

            {/* Members & Streaks Grid */}
            <div className="pod-section">
              <h2>Pod Members & Daily Streaks</h2>
              <div className="members-grid">
                {(activePod.members || [{ username: userName, email: userEmail, dailyStreak: 3, graceSkipsUsed: 0 }]).map(m => (
                  <div key={m.id || m.userId || m.email} className="member-card">
                    <div className="member-avatar">
                      {(m.username || m.email || 'S')[0].toUpperCase()}
                    </div>
                    <div className="member-info">
                      <strong className="member-name">{m.username || 'Student'}</strong>
                      <span className="member-email">{m.email}</span>
                      <div className="member-streak-chip">
                        <Flame size={13} /> {m.dailyStreak || 1} day streak
                      </div>
                    </div>
                    <span className="grace-badge">
                      {m.graceSkipsUsed || 0}/1 skips used
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {/* Next Discussion Schedule */}
            <div className="pod-section">
              <h2>Next Scheduled Discussion</h2>
              <div className="discussion-card">
                <Calendar size={20} className="accent-icon" />
                <div className="disc-info">
                  <strong>Weekly Study Check-in & Review</strong>
                  <span>Every Sunday at 7:00 PM · Scheduled by pod members</span>
                </div>
                <button type="button" className="btn-secondary" disabled>
                  Discussion Room Active Soon
                </button>
              </div>
            </div>
          </div>
        ) : (
          /* Empty / Create First Pod State */
          <div className="empty-pod-view">
            <Users size={48} strokeWidth={1.2} />
            <h2>Study Together in a Pod</h2>
            <p>
              A pod is a group of 2 to 15 students studying together. Every member has equal rights, shared accountability, and family plan pricing.
            </p>
            <button type="button" className="btn-primary" onClick={() => setShowCreate(true)}>
              <Plus size={16} /> Create your first pod
            </button>
          </div>
        )}
      </div>

      {/* Create Pod Modal */}
      {showCreate && (
        <div className="modal-overlay" onClick={e => e.target === e.currentTarget && setShowCreate(false)}>
          <div className="modal" role="dialog" aria-modal="true" aria-label="Create Study Pod">
            <h2>Create a Study Pod</h2>
            <form onSubmit={handleCreatePod}>
              <label htmlFor="pod-create-name" className="form-label">Pod Name</label>
              <input
                id="pod-create-name"
                className="form-input"
                placeholder="e.g. Molecular Bio Study Pod"
                value={newName}
                onChange={e => setNewName(e.target.value)}
                autoFocus
                required
              />

              <label htmlFor="pod-create-desc" className="form-label mt-3">Description</label>
              <input
                id="pod-create-desc"
                className="form-input"
                placeholder="What are you studying together?"
                value={newDesc}
                onChange={e => setNewDesc(e.target.value)}
              />

              <div className="toggle-setting-row mt-4">
                <div className="toggle-info">
                  <div className="toggle-title">
                    {newPrivate ? <Lock size={15} /> : <Globe size={15} />}
                    {newPrivate ? 'Private pod' : 'Public pod (Ranked on leaderboard)'}
                  </div>
                  <p className="toggle-sub">Private pods do not appear on the community leaderboard.</p>
                </div>
                <button
                  type="button"
                  className={`toggle ${newPrivate ? 'on' : ''}`}
                  onClick={() => setNewPrivate(v => !v)}
                  aria-pressed={newPrivate}
                >
                  <span />
                </button>
              </div>

              {/* Penalty rule notice before creation */}
              <div className="modal-rule-notice mt-3">
                <Flame size={14} />
                <span>Notice: All members share the 1-grace-skip-per-week attendance rule.</span>
              </div>

              <div className="modal-actions">
                <button
                  type="button"
                  className="btn-ghost"
                  onClick={() => {
                    setShowCreate(false)
                    if (location === '/pods/new') setLocation('/pods')
                  }}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="btn-primary"
                  disabled={!newName.trim()}
                >
                  Create Pod
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
