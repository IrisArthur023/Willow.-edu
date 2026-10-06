import { useState, useEffect } from 'react'
import { db } from '../Auth/firebase'
import { useAuth } from '../AuthContext'
import {
  collection, addDoc, serverTimestamp, query, orderBy, onSnapshot
} from 'firebase/firestore'
import { Search, BookOpen, Clock, ChevronRight, Sparkles } from 'lucide-react'

export default function ResearchView() {
  const { user } = useAuth()
  const [topic, setTopic] = useState('')
  const [status, setStatus] = useState('idle') // 'idle' | 'loading' | 'done' | 'error'
  const [result, setResult] = useState(null)
  const [history, setHistory] = useState([])
  const [viewing, setViewing] = useState(null) // viewing a past result

  // Load history
  useEffect(() => {
    if (!user) return
    const q = query(
      collection(db, 'users', user.uid, 'research'),
      orderBy('createdAt', 'desc')
    )
    const unsub = onSnapshot(q, snap => {
      setHistory(snap.docs.map(d => ({ id: d.id, ...d.data() })))
    })
    return unsub
  }, [user])

  async function doResearch() {
    if (!topic.trim()) return
    setStatus('loading')
    setResult(null)
    setViewing(null)

    // Simulated AI research (replace with real API call)
    await new Promise(r => setTimeout(r, 2200))
    const mockResult = generateMock(topic.trim())
    setResult(mockResult)
    setStatus('done')

    // Persist to Firestore
    await addDoc(collection(db, 'users', user.uid, 'research'), {
      topic: topic.trim(),
      result: mockResult,
      createdAt: serverTimestamp(),
    })
    setTopic('')
  }

  const display = viewing ? history.find(h => h.id === viewing) : result ? { topic: topic || '', result } : null

  return (
    <div className="view research-view">
      <div className="research-main">
        {/* Search box */}
        <div className="research-input-wrap">
          <h1 className="research-heading">Research anything</h1>
          <p className="research-sub">Get a structured study breakdown in seconds.</p>
          <div className="research-bar">
            <Search size={16} className="research-bar-icon" />
            <input
              id="research-input"
              value={topic}
              onChange={e => setTopic(e.target.value)}
              onKeyDown={e => e.key === 'Enter' && doResearch()}
              placeholder="e.g. How photosynthesis works for a first-year biology exam"
              aria-label="Research topic"
              disabled={status === 'loading'}
            />
            <button
              id="research-btn"
              className="btn-primary"
              onClick={doResearch}
              disabled={!topic.trim() || status === 'loading'}
            >
              {status === 'loading' ? <span className="spinner" /> : <><Sparkles size={15} /> Research</>}
            </button>
          </div>
        </div>

        {/* Result */}
        {status === 'loading' && (
          <div className="research-skeleton">
            {[200, 160, 240, 120, 180].map((w, i) => (
              <div key={i} className="skeleton-line" style={{ width: w }} />
            ))}
          </div>
        )}

        {display && status !== 'loading' && (
          <ResearchCard data={display} />
        )}

        {status === 'idle' && !display && (
          <div className="research-empty">
            <BookOpen size={40} strokeWidth={1.2} />
            <p>Enter a topic above to get started.</p>
          </div>
        )}
      </div>

      {/* Sidebar history */}
      {history.length > 0 && (
        <aside className="research-history">
          <h2>Research history</h2>
          <ul className="history-list">
            {history.map(h => (
              <li
                key={h.id}
                className={`history-item ${viewing === h.id ? 'active' : ''}`}
                onClick={() => { setViewing(h.id); setStatus('done') }}
              >
                <div className="history-topic">{h.topic}</div>
                <div className="history-meta">
                  <Clock size={11} />
                  <span>{formatDate(h.createdAt)}</span>
                  <ChevronRight size={13} />
                </div>
              </li>
            ))}
          </ul>
        </aside>
      )}
    </div>
  )
}

function ResearchCard({ data }) {
  const r = data.result
  if (!r) return null
  return (
    <div className="research-card">
      <h2 className="rc-topic">{data.topic}</h2>
      <div className="rc-section">
        <h3>Overview</h3>
        <p>{r.overview}</p>
      </div>
      <div className="rc-section">
        <h3>Key Concepts</h3>
        <ul className="rc-concepts">
          {(r.concepts || []).map((c, i) => (
            <li key={i}>
              <strong>{c.term}</strong> — {c.def}
            </li>
          ))}
        </ul>
      </div>
      <div className="rc-section">
        <h3>Study Tips</h3>
        <ol className="rc-tips">
          {(r.tips || []).map((t, i) => <li key={i}>{t}</li>)}
        </ol>
      </div>
      {r.analogy && (
        <div className="rc-analogy">
          <Sparkles size={14} /> <strong>Analogy:</strong> {r.analogy}
        </div>
      )}
    </div>
  )
}

function generateMock(topic) {
  return {
    overview: `${topic} is a foundational concept that spans multiple disciplines. Understanding it deeply requires grasping both its theoretical underpinnings and real-world applications. This breakdown is designed to help you build a durable mental model.`,
    concepts: [
      { term: 'Core Mechanism', def: `The primary process by which ${topic.toLowerCase()} operates, forming the basis of all related phenomena.` },
      { term: 'Key Variables', def: 'The inputs and outputs that determine how the system behaves under different conditions.' },
      { term: 'Common Misconceptions', def: 'Students often confuse the surface-level description with the underlying cause — focus on the "why" not just the "what".' },
      { term: 'Real-World Examples', def: 'Grounding abstract concepts in concrete examples dramatically improves retention and recall.' },
    ],
    tips: [
      'Start with the big picture: what problem does this concept solve?',
      'Draw a simple diagram from memory before reviewing your notes.',
      'Explain it to someone else — or to a rubber duck — in plain language.',
      'Connect it to something you already know well.',
      'Test yourself with practice questions within 24 hours.',
    ],
    analogy: `Think of ${topic.toLowerCase()} like a recipe: the ingredients are the inputs, the cooking process is the mechanism, and the dish is the output. Change any ingredient and the result shifts.`,
  }
}

function formatDate(ts) {
  if (!ts) return ''
  const d = ts.toDate ? ts.toDate() : new Date(ts)
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
}
