import { useCallback, useEffect, useState } from 'react'
import { Link } from 'wouter'
import { ArrowRight, BookOpen, Check, Clock3, Plus, RotateCcw, Sparkles } from 'lucide-react'
import { useAuth } from '../../AuthContext'
import { featureApi } from '../../services/featureApi'
import { studyApi } from '../../services/studyApi'
import '../featureStyles.css'
import './study.css'

export default function StudyToolsView() {
  const { user } = useAuth()
  const uid = user?.uid || user?.id
  const [cards, setCards] = useState([])
  const [active, setActive] = useState(null)
  const [flipped, setFlipped] = useState(false)
  const [form, setForm] = useState({ front: '', back: '' })
  const [quizAnswer, setQuizAnswer] = useState('')
  const [quizState, setQuizState] = useState('')
  const [topic, setTopic] = useState('')
  const [teachBack, setTeachBack] = useState('')
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')

  const load = useCallback(async () => {
    if (!uid) return
    try {
      const list = await featureApi.list(uid, 'flashcards')
      setCards(list)
      setActive(list.find(card => !card.nextReviewAt || new Date(card.nextReviewAt) <= new Date()) || null)
    } catch (requestError) { setError(requestError.message) }
  }, [uid])
  useEffect(() => { load() }, [load])

  async function addCard(event) {
    event.preventDefault(); setError(''); setMessage('')
    try { await featureApi.create(uid, 'flashcards', { front: form.front.trim(), back: form.back.trim(), repetitions: 0 }); setForm({ front: '', back: '' }); await load(); setMessage('Flashcard added to your review queue.') }
    catch (requestError) { setError(requestError.message) }
  }

  async function rateCard(rating) {
    if (!active) return
    try { await featureApi.reviewFlashcard(uid, active.id, rating); await load(); setFlipped(false); setMessage('Review saved. Keep going at your own pace.') }
    catch (requestError) { setError(requestError.message) }
  }

  async function saveTeachBack(event) {
    event.preventDefault(); setError(''); setMessage('')
    if (!teachBack.trim()) return
    try { await studyApi.createNote(uid, { body: `# Teach it back: ${topic.trim() || 'Study reflection'}\n\n${teachBack.trim()}`, tags: ['teach-back'] }); setTeachBack(''); setMessage('Your explanation is saved in Notes.') }
    catch (requestError) { setError(requestError.message) }
  }

  function checkAnswer(event) {
    event.preventDefault()
    if (!active || !quizAnswer.trim()) return
    const correct = quizAnswer.trim().toLowerCase() === String(active.back || '').trim().toLowerCase()
    setQuizState(correct ? 'That matches the answer.' : 'Take another look, then reveal the card when you’re ready.')
  }

  return (
    <main className="feature-page study-page">
      <header className="feature-header"><div><p className="feature-eyebrow">STUDY TOOLS</p><h1>Learn, one idea at a time.</h1><p>Short reviews, honest recall, and a quiet place to explain what you know.</p></div><div className="feature-header-icon"><BookOpen /></div></header>
      {featureApi.mockMode && <p className="feature-mode-note">Preview flashcards are stored on this device until the study endpoints are connected.</p>}
      {error && <p className="feature-error" role="alert">{error}</p>}{message && <p className="study-message" role="status">{message}</p>}
      <div className="study-tools-grid">
        <section className="feature-card review-card"><div className="feature-card-title"><div><p className="feature-eyebrow">SPACED REVIEW</p><h2>A moment to remember</h2></div><RotateCcw size={18} /></div><p className="study-queue-count">{cards.filter(card => !card.nextReviewAt || new Date(card.nextReviewAt) <= new Date()).length} cards ready when you are</p>
          {active ? <><button type="button" className={`study-flashcard${flipped ? ' flipped' : ''}`} onClick={() => setFlipped(!flipped)} aria-label={flipped ? 'Show prompt' : 'Reveal answer'}><span>{flipped ? active.back : active.front}</span><small>{flipped ? 'Answer · tap to return' : 'Prompt · tap to reveal'}</small></button>{flipped && <div className="study-rating-row"><button type="button" onClick={() => rateCard(0)}>Again</button><button type="button" onClick={() => rateCard(1)}>Hard</button><button type="button" onClick={() => rateCard(2)}>Good</button><button type="button" onClick={() => rateCard(3)}>Easy</button></div>}</> : <p className="feature-empty">Your review queue is clear. Add a flashcard or return when you have a new idea to practise.</p>}
        </section>
        <section className="feature-card"><div className="feature-card-title"><div><p className="feature-eyebrow">BUILD YOUR DECK</p><h2>Make a flashcard</h2></div><Plus size={18} /></div><form className="study-form" onSubmit={addCard}><label>Prompt<input value={form.front} onChange={event => setForm({ ...form, front: event.target.value })} required maxLength={300} /></label><label>Answer<textarea value={form.back} onChange={event => setForm({ ...form, back: event.target.value })} required rows={3} maxLength={1000} /></label><button type="submit" className="feature-primary-button">Add card <ArrowRight size={15} /></button></form></section>
        <section className="feature-card"><div className="feature-card-title"><div><p className="feature-eyebrow">SELF-TEST</p><h2>Recall without looking</h2></div><Check size={18} /></div>{active ? <form className="study-form" onSubmit={checkAnswer}><p className="study-quiz-question">{active.front}</p><label>Your answer<input value={quizAnswer} onChange={event => { setQuizAnswer(event.target.value); setQuizState('') }} /></label><button className="feature-quiet-button" type="submit">Check answer</button>{quizState && <p className="study-message" role="status">{quizState}</p>}<button type="button" className="study-reveal-button" onClick={() => { setFlipped(true); setQuizState('') }}>Reveal answer</button></form> : <p className="feature-empty">Add cards to make a small recall quiz from your own notes.</p>}</section>
        <section className="feature-card"><div className="feature-card-title"><div><p className="feature-eyebrow">TEACH IT BACK</p><h2>Explain it in your own words</h2></div><Sparkles size={18} /></div><form className="study-form" onSubmit={saveTeachBack}><label>Topic<input value={topic} onChange={event => setTopic(event.target.value)} placeholder="What did you study?" maxLength={120} /></label><label>Your explanation<textarea value={teachBack} onChange={event => setTeachBack(event.target.value)} rows={4} maxLength={2000} placeholder="Write what you understand, as if explaining to a friend…" /></label><button type="submit" className="feature-primary-button">Save reflection <ArrowRight size={15} /></button></form></section>
      </div>
      <Link href="/focus" className="study-focus-link"><Clock3 size={17} /><span>Ready for a longer session?</span> Open the focus timer <ArrowRight size={15} /></Link>
    </main>
  )
}
