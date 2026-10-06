import { useState, useEffect } from 'react'
import { db } from '../Auth/firebase'
import { useAuth } from '../AuthContext'
import {
  collection, addDoc, updateDoc, deleteDoc,
  doc, serverTimestamp, query, orderBy, onSnapshot
} from 'firebase/firestore'
import { Users, Plus, Trash2, BookOpen, Clock, Lock, Globe } from 'lucide-react'

export default function PodsView() {
  const { user } = useAuth()
  const [pods, setPods] = useState([])
  const [activePod, setActivePod] = useState(null)
  const [showCreate, setShowCreate] = useState(false)
  const [newName, setNewName] = useState('')
  const [newDesc, setNewDesc] = useState('')
  const [newPrivate, setNewPrivate] = useState(true)

  useEffect(() => {
    if (!user) return
    const q = query(collection(db, 'users', user.uid, 'pods'), orderBy('createdAt', 'desc'))
    const unsub = onSnapshot(q, snap => {
      const list = snap.docs.map(d => ({ id: d.id, ...d.data() }))
      setPods(list)
      if (!activePod && list.length) setActivePod(list[0].id)
    })
    return unsub
  }, [user])

  async function createPod() {
    if (!newName.trim()) return
    const ref = await addDoc(collection(db, 'users', user.uid, 'pods'), {
      name: newName.trim(),
      description: newDesc.trim(),
      isPrivate: newPrivate,
      members: [user.uid],
      createdAt: serverTimestamp(),
      sessionCount: 0,
    })
    setActivePod(ref.id)
    setShowCreate(false)
    setNewName('')
    setNewDesc('')
  }

  async function deletePod(id) {
    await deleteDoc(doc(db, 'users', user.uid, 'pods', id))
    if (activePod === id) setActivePod(pods.find(p => p.id !== id)?.id || null)
  }

  const pod = pods.find(p => p.id === activePod)

  return (
    <div className="view pods-view">
      {/* Pod list sidebar */}
      <aside className="pods-sidebar">
        <div className="pods-sidebar-top">
          <h2>Study Pods</h2>
          <button className="btn-icon" id="new-pod-btn" onClick={() => setShowCreate(true)} aria-label="Create pod">
            <Plus size={18} />
          </button>
        </div>
        <ul className="pods-list">
          {pods.map(p => (
            <li
              key={p.id}
              className={`pod-item ${p.id === activePod ? 'active' : ''}`}
              onClick={() => setActivePod(p.id)}
            >
              <div className="pod-icon">{p.name[0].toUpperCase()}</div>
              <div className="pod-info">
                <span className="pod-name">{p.name}</span>
                <span className="pod-meta">
                  {p.isPrivate ? <Lock size={10} /> : <Globe size={10} />}
                  {p.isPrivate ? ' Private' : ' Public'}
                  {' · '}{p.members?.length || 1} member{p.members?.length !== 1 ? 's' : ''}
                </span>
              </div>
            </li>
          ))}
          {pods.length === 0 && (
            <li className="pods-empty">No pods yet.</li>
          )}
        </ul>
      </aside>

      {/* Pod detail */}
      <div className="pod-detail">
        {pod ? (
          <>
            <div className="pod-header">
              <div className="pod-avatar">{pod.name[0].toUpperCase()}</div>
              <div>
                <h1 className="pod-title">{pod.name}</h1>
                {pod.description && <p className="pod-desc">{pod.description}</p>}
                <div className="pod-badges">
                  <span className="badge">{pod.isPrivate ? <><Lock size={11} /> Private</> : <><Globe size={11} /> Public</>}</span>
                  <span className="badge"><Users size={11} /> {pod.members?.length || 1} member{pod.members?.length !== 1 ? 's' : ''}</span>
                  <span className="badge"><Clock size={11} /> Created {formatDate(pod.createdAt)}</span>
                </div>
              </div>
              <button className="btn-icon btn-danger ml-auto" onClick={() => deletePod(pod.id)} aria-label="Delete pod">
                <Trash2 size={16} />
              </button>
            </div>

            {/* Shared notes / resources placeholder */}
            <div className="pod-body">
              <div className="pod-section">
                <h2><BookOpen size={16} /> Shared Notes</h2>
                <div className="pod-empty-state">
                  <p>Shared notes will appear here. Invite others to collaborate in real time.</p>
                  <button className="btn-ghost" disabled>Invite members (coming soon)</button>
                </div>
              </div>

              <div className="pod-section">
                <h2><Clock size={16} /> Focus Sessions</h2>
                <div className="pod-empty-state">
                  <p>Sync your focus sessions with pod members and hold each other accountable.</p>
                  <button className="btn-ghost" disabled>Start group session (coming soon)</button>
                </div>
              </div>
            </div>
          </>
        ) : (
          <div className="pod-placeholder">
            <Users size={48} strokeWidth={1.2} />
            <h2>Create your first Study Pod</h2>
            <p>A pod is a shared space for studying together — shared notes, focus sessions, and accountability.</p>
            <button className="btn-primary" onClick={() => setShowCreate(true)}>
              <Plus size={16} /> Create pod
            </button>
          </div>
        )}
      </div>

      {/* Create modal */}
      {showCreate && (
        <div className="modal-overlay" onClick={e => e.target === e.currentTarget && setShowCreate(false)}>
          <div className="modal" role="dialog" aria-modal="true" aria-label="Create study pod">
            <h2>Create a Study Pod</h2>
            <label htmlFor="pod-name">Pod name</label>
            <input
              id="pod-name"
              value={newName}
              onChange={e => setNewName(e.target.value)}
              placeholder="e.g. Bio 101 Study Group"
              autoFocus
              onKeyDown={e => e.key === 'Enter' && createPod()}
            />
            <label htmlFor="pod-desc">Description (optional)</label>
            <input
              id="pod-desc"
              value={newDesc}
              onChange={e => setNewDesc(e.target.value)}
              placeholder="What are you studying together?"
            />
            <div className="toggle-row">
              <span>Private pod</span>
              <button
                className={`toggle ${newPrivate ? 'on' : ''}`}
                onClick={() => setNewPrivate(v => !v)}
                aria-pressed={newPrivate}
                id="pod-private-toggle"
              >
                <span />
              </button>
            </div>
            <div className="modal-actions">
              <button className="btn-ghost" onClick={() => setShowCreate(false)}>Cancel</button>
              <button className="btn-primary" onClick={createPod} disabled={!newName.trim()}>Create pod</button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

function formatDate(ts) {
  if (!ts) return ''
  const d = ts.toDate ? ts.toDate() : new Date(ts)
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
}
