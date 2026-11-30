import { useCallback, useEffect, useState } from 'react'
import { UsersRound, Plus, Link as LinkIcon, CalendarPlus, Timer, ArrowUpRight } from 'lucide-react'
import { useAuth } from '../../AuthContext'
import { studyApi } from '../../services/studyApi'
import { featureApi } from '../../services/featureApi'
import '../featureStyles.css'
import './pods.css'

export default function PodsView() {
  const { user } = useAuth()
  const uid = user?.uid || user?.id
  const [pods, setPods] = useState([])
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [joinCode, setJoinCode] = useState('')
  const [deadline, setDeadline] = useState({ podId: '', title: '', dueAt: '' })
  const [activeSession, setActiveSession] = useState(null)
  const [seconds, setSeconds] = useState(0)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [loading, setLoading] = useState(false)

  const load = useCallback(async () => {
    if (!uid) return
    try { setPods(await studyApi.getPods(uid) || []) }
    catch (requestError) { setError(requestError.message) }
  }, [uid])
  useEffect(() => { load() }, [load])

  useEffect(() => {
    if (!activeSession) return undefined
    const interval = window.setInterval(() => setSeconds(value => value + 1), 1000)
    return () => window.clearInterval(interval)
  }, [activeSession])

  async function createPod(event) {
    event.preventDefault(); setError('')
    try { await studyApi.createPod(uid, { name: name.trim(), description: description.trim(), isPrivate: true, userEmail: user?.email, userName: user?.username }); setName(''); setDescription(''); await load() }
    catch (requestError) { setError(requestError.message) }
  }

  async function joinPod(event) {
    event.preventDefault(); setError('')
    try { await studyApi.joinPod(uid, joinCode.trim(), { userEmail: user?.email, userName: user?.username }); setJoinCode(''); await load() }
    catch (requestError) { setError(requestError.message) }
  }

  async function shareDeadline(event) {
    event.preventDefault(); setError(''); setMessage('')
    try { await featureApi.createPodDeadline(deadline.podId, { title: deadline.title.trim(), dueAt: deadline.dueAt }); setDeadline({ podId: '', title: '', dueAt: '' }); setMessage('Deadline shared with your pod.') }
    catch (requestError) { setError(requestError.message) }
  }

  async function endSession() {
    if (!activeSession) return
    setLoading(true); setError('')
    try {
      const minutes = Math.max(1, Math.round(seconds / 60))
      await featureApi.createPodFocusSession(activeSession.id, { subject: activeSession.subject, startedAt: activeSession.startedAt, minutes })
      setMessage('Your shared focus session is saved.')
    } catch (requestError) { setError(requestError.message) }
    finally { setActiveSession(null); setSeconds(0); setLoading(false) }
  }

  return (
    <main className="feature-page pods-page">
      <header className="feature-header"><div><p className="feature-eyebrow">LEARN SIDE BY SIDE</p><h1>Find your people.</h1><p>Small study groups, shared focus, and deadlines you can meet together.</p></div><div className="feature-header-icon"><UsersRound /></div></header>
      {error && <p className="feature-error" role="alert">{error}</p>}{message && <p className="pods-message" role="status">{message}</p>}
      <div className="pods-tools-grid"><section className="feature-card"><p className="feature-eyebrow">START A POD</p><h2>Make a little study space</h2><form className="pods-form" onSubmit={createPod}><label>Pod name<input value={name} onChange={event => setName(event.target.value)} required maxLength={80} /></label><label>What are you working on?<textarea value={description} onChange={event => setDescription(event.target.value)} rows={2} maxLength={300} /></label><button className="feature-primary-button"><Plus size={15} /> Create pod</button></form></section><section className="feature-card"><p className="feature-eyebrow">JOIN A POD</p><h2>Bring your invite code</h2><form className="pods-form" onSubmit={joinPod}><label>Invite code<input value={joinCode} onChange={event => setJoinCode(event.target.value)} required maxLength={32} /></label><button className="feature-quiet-button"><LinkIcon size={15} /> Join pod</button></form></section></div>
      {pods.length ? <div className="pods-list">{pods.map(pod => <article className="feature-card pod-card" key={pod.id}><div className="pod-card-top"><div><p className="feature-eyebrow">{pod.podNumber || `${pod.members?.length || 1} MEMBERS`}</p><h2>{pod.name}</h2></div><span className="pod-members"><UsersRound size={14} /> {pod.members?.length || 1}</span></div><p className="pod-description">{pod.description || 'A shared place to keep each other company while you study.'}</p>{pod.inviteCode && <p className="pod-code">Invite code <strong>{pod.inviteCode}</strong></p>}<div className="pod-deadlines"><p className="feature-eyebrow">SHARED DEADLINES</p>{(pod.deadlines || []).length ? pod.deadlines.map(item => <p key={item.id}>{item.title} <span>{item.dueAt}</span></p>) : <span>No shared deadlines yet.</span>}</div><button className="feature-quiet-button" type="button" onClick={() => { setActiveSession({ id: pod.id, subject: `Shared focus · ${pod.name}`, startedAt: new Date().toISOString() }); setSeconds(0); setMessage('Shared focus started. Take a break or finish when you’re ready.') }} disabled={Boolean(activeSession)}><Timer size={15} /> Start shared focus</button><button className="pod-add-deadline" type="button" onClick={() => setDeadline({ podId: pod.id, title: '', dueAt: '' })}><CalendarPlus size={15} /> Add a shared deadline <ArrowUpRight size={14} /></button></article>)}</div> : <p className="feature-empty">Your pods will appear here. Start one with a study partner or join with an invite code.</p>}
      {deadline.podId && <form className="pod-deadline-form feature-card" onSubmit={shareDeadline}><h2>Share a deadline</h2><label>What needs doing?<input autoFocus value={deadline.title} onChange={event => setDeadline({ ...deadline, title: event.target.value })} required maxLength={120} /></label><label>Due date<input type="date" value={deadline.dueAt} onChange={event => setDeadline({ ...deadline, dueAt: event.target.value })} required /></label><div><button className="feature-primary-button">Share deadline</button><button type="button" className="feature-quiet-button" onClick={() => setDeadline({ podId: '', title: '', dueAt: '' })}>Cancel</button></div></form>}
      {activeSession && <div className="pod-session-banner" role="status"><Timer size={16} /> Focusing with {activeSession.subject} · {Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, '0')} <button type="button" onClick={endSession} disabled={loading}>{loading ? 'Saving…' : 'Finish session'}</button></div>}
    </main>
  )
}
