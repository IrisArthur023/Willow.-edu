import { useState, useEffect } from 'react'
import { useAuth } from '../AuthContext'
import { BookOpen, Clock, ChevronRight, Volume2, Plus, Camera } from 'lucide-react'
import { useVoice } from '../services/useVoice'
import VoiceButton from '../components/VoiceButton'
import ReadAloudPlayer from '../components/ReadAloudPlayer'
import { studyApi } from '../services/studyApi'

export default function ResearchView() {
  const { user } = useAuth()
  const [topic, setTopic] = useState('')
  const [status, setStatus] = useState('idle') // 'idle' | 'loading' | 'done' | 'error'
  const [result, setResult] = useState(null)
  const [resultTopic, setResultTopic] = useState('')
  const [error, setError] = useState('')
  const [history, setHistory] = useState([])
  const [viewing, setViewing] = useState(null) // viewing a past result
  const [voicePrefs, setVoicePrefs] = useState({
    showMicButton: true,
    showReadAloud: true,
    voice: '',
    speed: 1.0,
    language: 'en-US'
  })

  const userId = user?.uid || user?.id

  // Load voice preferences
  useEffect(() => {
    if (!userId) return
    studyApi.getVoiceSettings(userId).then(prefs => {
      if (prefs) setVoicePrefs(prefs)
    })
  }, [userId])

  // Voice Hook
  const voice = useVoice({
    language: voicePrefs.language || 'en-US',
    speed: voicePrefs.speed || 1.0,
    voiceName: voicePrefs.voice || '',
    onTranscript: (liveTranscript) => {
      // Live words appear in the box, never auto-submitting
      setTopic(prev => {
        // If typing was previously empty, replace; else append cleanly
        if (!prev) return liveTranscript
        if (prev.endsWith(' ')) return `${prev}${liveTranscript}`
        return `${prev} ${liveTranscript}`
      })
    }
  })

  // Load saved research history from the backend
  useEffect(() => {
    if (!userId) return
    let active = true
    studyApi.getResearchHistory()
      .then(items => { if (active) setHistory(items) })
      .catch(err => console.warn('Research history could not be loaded:', err))
    return () => { active = false }
  }, [userId])

  async function doResearch() {
    if (!topic.trim()) return
    const submittedTopic = topic.trim()
    setStatus('loading')
    setResult(null)
    setViewing(null)
    setError('')
    voice.stopSpeaking()

    try {
      const response = await studyApi.researchTopic(submittedTopic)
      const researchResult = {
        overview: response.summary,
        notes: response.notes || [],
        sources: response.sources || [],
        remaining: response.remaining,
      }
      setResultTopic(submittedTopic)
      setResult(researchResult)
      setStatus('done')
      try {
        const item = await studyApi.saveResearch({ topic: submittedTopic, result: researchResult })
        setHistory(prev => [item, ...prev])
      } catch (saveError) {
        console.error('Research result could not be saved:', saveError)
      }
      setTopic('')
    } catch (researchError) {
      setError(researchError.message || 'Research failed. Please try again.')
      setStatus('error')
    }
  }

  const display = viewing ? history.find(h => h.id === viewing) : result ? { topic: resultTopic, result } : null

  // Build full summary text for read-aloud
  const summaryText = display?.result ? [
    display.topic,
    display.result.overview,
    ...(display.result.notes || []).flatMap(section => [section.heading, ...(section.points || [])]),
    ...(display.result.concepts || []).map(c => `${c.term}: ${c.def}`),
    ...(display.result.tips || []).map(t => t),
    display.result.analogy ? `Analogy: ${display.result.analogy}` : ''
  ].filter(Boolean).join('. ') : ''

  return (
    <div className="view research-view">
      <div className="research-main">
        {/* Search box with integrated Speak button */}
        <div className="research-input-wrap">
          <h1 className="research-heading">Research anything</h1>
          <p className="research-sub">Get a structured study breakdown in seconds.</p>

          <div className="research-gemini-bar">
            {/* Left + button */}
            <button
              type="button"
              title="Add study prompt or subject"
              aria-label="Add prompt"
              onClick={() => {
                if (!topic) setTopic('Explain ')
              }}
            >
              <Plus size={18} />
            </button>

            {/* Input field */}
            <input
              id="research-input"
              className="gemini-input"
              value={topic}
              onChange={e => setTopic(e.target.value)}
              onKeyDown={e => e.key === 'Enter' && doResearch()}
              placeholder="Ask Willow or explore a study topic..."
              aria-label="Ask Willow or explore a study topic"
              disabled={status === 'loading'}
              autoComplete="off"
            />

            {/* Right action group */}
            <div className="gemini-bar-actions">
              {/* Push-to-talk microphone button */}
              <VoiceButton
                isListening={voice.isListening}
                hasSpeechSupport={voice.hasSpeechSupport}
                micDenied={voice.micDenied}
                showPrivacyNotice={voice.showPrivacyNotice}
                onToggle={voice.toggleListening}
                onDismissPrivacy={voice.dismissPrivacyNotice}
                visible={voicePrefs.showMicButton}
              />

              {/* Lens / Scanner button */}
              <button
                type="button"
                className="gemini-icon-btn"
                title="Scan diagram or textbook note"
                aria-label="Scan diagram or textbook note"
                onClick={() => {
                  setTopic(prev => prev ? `${prev} (step-by-step breakdown)` : 'Break down this concept step by step')
                }}
              >
                <Camera size={17} />
              </button>

              {/* Search button with magnifying glass SVG */}
              <button
                id="research-btn"
                type="button"
                className="gemini-aimode-btn"
                onClick={doResearch}
                disabled={!topic.trim() || status === 'loading'}
                aria-label="Search"
                title="Search"
              >
                {status === 'loading' ? (
                  <span className="spinner-mini" />
                ) : (
                  <svg
                    width="16"
                    height="16"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    className="aimode-icon"
                    aria-hidden="true"
                  >
                    <circle cx="11" cy="11" r="8" />
                    <line x1="21" y1="21" x2="16.65" y2="16.65" />
                  </svg>
                )}
              </button>
            </div>
          </div>
        </div>

        {/* Result */}
        {status === 'error' && <div className="research-empty" role="alert"><p>{error}</p></div>}

        {status === 'loading' && (
          <div className="research-skeleton">
            {[200, 160, 240, 120, 180].map((w, i) => (
              <div key={i} className="skeleton-line" style={{ width: w }} />
            ))}
          </div>
        )}

        {display && status !== 'loading' && (
          <div className="study-summary-wrapper">
            <div className="summary-top-bar">
              {/* Read Aloud button on Study Summary screen */}
              <ReadAloudPlayer
                text={summaryText}
                isPlaying={voice.isPlaying}
                isPaused={voice.isPaused}
                speed={voicePrefs.speed}
                onPlay={(txt) => voice.speakText(txt)}
                onPause={voice.pauseSpeaking}
                onResume={voice.resumeSpeaking}
                onStop={voice.stopSpeaking}
                onSpeedChange={(newSpeed) => {
                  setVoicePrefs(prev => ({ ...prev, speed: newSpeed }))
                  studyApi.saveVoiceSettings(userId, { speed: newSpeed })
                }}
                visible={voicePrefs.showReadAloud}
              />
            </div>
            <ResearchContent data={display} />
          </div>
        )}

        {status === 'idle' && !display && (
          <div className="research-empty">
            <BookOpen size={40} strokeWidth={1.2} />
            <p>Enter a topic above or press speak to get started.</p>
          </div>
        )}
      </div>

      {/* Sidebar history with quick Read Aloud button */}
      {history.length > 0 && (
        <aside className="research-history">
          <h2>Saved summaries</h2>
          <ul className="history-list">
            {history.map(h => {
              const hText = h.result ? [h.topic, h.result.overview, ...(h.result.notes || []).flatMap(section => [section.heading, ...(section.points || [])])].filter(Boolean).join('. ') : h.topic
              return (
                <li
                  key={h.id}
                  className={`history-item ${viewing === h.id ? 'active' : ''}`}
                >
                  <div
                    className="history-content"
                    onClick={() => { setViewing(h.id); setStatus('done') }}
                  >
                    <div className="history-topic">{h.topic}</div>
                    <div className="history-meta">
                      <Clock size={11} />
                      <span>{formatDate(h.createdAt)}</span>
                      <ChevronRight size={13} />
                    </div>
                  </div>

                  {voicePrefs.showReadAloud && (
                    <button
                      type="button"
                      className="history-speak-btn"
                      onClick={(e) => {
                        e.stopPropagation()
                        setViewing(h.id)
                        setStatus('done')
                        voice.speakText(hText)
                      }}
                      title="Read aloud this summary"
                      aria-label={`Read aloud ${h.topic}`}
                    >
                      <Volume2 size={13} />
                    </button>
                  )}
                </li>
              )
            })}
          </ul>
        </aside>
      )}
    </div>
  )
}

function ResearchContent({ data }) {
  const r = data.result
  if (!r) return null
  return (
    <article className="research-result" aria-label={`Study breakdown for ${data.topic}`}>
      <header className="rc-header">
        <h2 className="rc-topic">{data.topic}</h2>
      </header>

      <section className="rc-section">
        <h3>Overview</h3>
        <p className="rc-overview-text">{r.overview}</p>
      </section>

      {r.notes?.length > 0 ? r.notes.map((section, index) => (
        <section className="rc-section" key={`${section.heading}-${index}`}>
          <h3>{section.heading}</h3>
          <ul className="rc-concepts">
            {(section.points || []).map((point, pointIndex) => <li key={pointIndex}>{point}</li>)}
          </ul>
        </section>
      )) : <>
        <section className="rc-section">
          <h3>Key Concepts</h3>
          <ul className="rc-concepts">
            {(r.concepts || []).map((c, i) => <li key={i}><strong className="concept-term">{c.term}</strong><span className="concept-sep"> ? </span><span className="concept-def">{c.def}</span></li>)}
          </ul>
        </section>
        <section className="rc-section">
          <h3>Study Tips</h3>
          <ol className="rc-tips">{(r.tips || []).map((t, i) => <li key={i}>{t}</li>)}</ol>
        </section>
      </>}

      {r.sources?.length > 0 && (
        <section className="rc-section">
          <h3>Sources</h3>
          <ul className="rc-concepts">
            {r.sources.map((source, index) => <li key={`${source.url}-${index}`}><a href={source.url} target="_blank" rel="noreferrer">{source.title || source.url}</a></li>)}
          </ul>
        </section>
      )}

      {r.analogy && (
        <section className="rc-analogy">
          <strong>Analogy:</strong> {r.analogy}
        </section>
      )}
    </article>
  )
}

function formatDate(ts) {
  if (!ts) return ''
  const d = ts.toDate ? ts.toDate() : new Date(ts)
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
}
