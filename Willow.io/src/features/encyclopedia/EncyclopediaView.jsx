import { useEffect, useState } from 'react'
import { ArrowRight, ArrowUp, ArrowUpRight, BookOpen, Sparkles } from 'lucide-react'
import { featureApi } from '../../services/featureApi'
import '../featureStyles.css'
import './encyclopedia.css'

export default function EncyclopediaView() {
  const [prompt, setPrompt] = useState(() => new URLSearchParams(window.location.search).get('q') || '')
  const [mode, setMode] = useState('lookup')
  const [results, setResults] = useState([])
  const [entry, setEntry] = useState(null)
  const [answer, setAnswer] = useState(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [searched, setSearched] = useState(false)

  async function search(value) {
    setBusy(true); setError(''); setEntry(null); setAnswer(null); setSearched(true)
    try { setResults(await featureApi.searchEncyclopedia(value)) }
    catch (requestError) { setResults([]); setError(requestError.message) }
    finally { setBusy(false) }
  }

  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    const initialQuery = params.get('q')?.trim()
    if (!initialQuery) return undefined
    let active = true
    featureApi.searchEncyclopedia(initialQuery)
      .then(list => { if (active) { setResults(list); setSearched(true) } })
      .catch(requestError => { if (active) { setResults([]); setError(requestError.message); setSearched(true) } })
    return () => { active = false }
  }, [])

  async function openEntry(result) {
    setBusy(true); setError(''); setAnswer(null)
    try {
      const value = await featureApi.getEncyclopediaEntry(result.id || result.title)
      if (!value) { setEntry(null); setError('No encyclopedia entry was found for that topic.') }
      else setEntry({ ...value, sources: safeSources(value.sources) })
    } catch (requestError) { setError(requestError.message) }
    finally { setBusy(false) }
  }

  async function ask(value) {
    setBusy(true); setError(''); setAnswer(null); setEntry(null); setResults([]); setSearched(false)
    try {
      const result = await featureApi.askEncyclopedia(value)
      const sources = safeSources(result.sources)
      setAnswer(result.answer && sources.length ? { text: result.answer, sources, question: value } : null)
      if (!result.answer || sources.length === 0) setError('A sourced answer was not found for this question.')
    } catch (requestError) { setError(requestError.message) }
    finally { setBusy(false) }
  }

  async function submitPrompt(event) {
    event.preventDefault()
    const value = prompt.trim()
    if (!value) return
    if (mode === 'lookup') await search(value)
    else await ask(value)
  }

  return (
    <main className="feature-page encyclopedia-page">
      <header className="encyclopedia-hero">
        <p className="feature-eyebrow">A FIELD GUIDE TO EVERYTHING</p>
        <h1>Follow your curiosity.</h1>
        <p>Look something up, or ask Willow and get a short answer with its sources.</p>
      </header>

      {featureApi.mockMode && <p className="feature-mode-note">Encyclopedia endpoints are in preview mode. No article is fabricated when search has no results.</p>}

      <section className="encyclopedia-composer-wrap" aria-label="Search or ask Willow">
        <form className="encyclopedia-composer" onSubmit={submitPrompt}>
          <label className="encyclopedia-prompt-label" htmlFor="encyclopedia-prompt">{mode === 'lookup' ? 'Search encyclopedia' : 'Ask Willow'}</label>
          <textarea
            id="encyclopedia-prompt"
            rows={2}
            maxLength={500}
            value={prompt}
            onChange={event => setPrompt(event.target.value)}
            placeholder="What have you been wondering about?"
          />
          <div className="encyclopedia-composer-controls">
            <div className="encyclopedia-mode-switch" role="group" aria-label="Choose how to explore">
              <button type="button" className={mode === 'lookup' ? 'active' : ''} aria-pressed={mode === 'lookup'} onClick={() => setMode('lookup')}><BookOpen size={15} /> Look it up</button>
              <button type="button" className={mode === 'ask' ? 'active' : ''} aria-pressed={mode === 'ask'} onClick={() => setMode('ask')}><Sparkles size={15} /> Ask Willow</button>
            </div>
            <button className="encyclopedia-submit" type="submit" aria-label={mode === 'lookup' ? 'Look it up' : 'Ask Willow'} disabled={busy || !prompt.trim()}>
              {busy ? <span className="encyclopedia-spinner" aria-hidden="true" /> : <ArrowUp size={22} />}
            </button>
          </div>
        </form>
        <p className="encyclopedia-composer-hint">Look it up opens an encyclopedia entry. Ask Willow writes a short answer from several sources.</p>
      </section>

      {error && <p className="feature-error" role="status">{error}</p>}
      {busy && <div className="encyclopedia-thinking" role="status"><Sparkles size={16} /> {mode === 'lookup' ? 'Looking through the encyclopedia…' : 'Finding a sourced answer…'}</div>}
      {searched && !busy && !error && results.length === 0 && <p className="encyclopedia-not-found">No entry found for “{prompt}”. Try another topic.</p>}
      {results.length > 0 && !entry && <section className="encyclopedia-results" aria-label="Search results">{results.map(result => <button type="button" className="encyclopedia-result" key={result.id || result.title} onClick={() => openEntry(result)}><span><strong>{result.title}</strong><small>{result.summary || 'Open this topic to explore the entry.'}</small></span><ArrowUpRight size={17} /></button>)}</section>}

      {entry && <article className="encyclopedia-entry">
        <p className="encyclopedia-card-kicker">ENCYCLOPEDIA ENTRY</p>
        <h2>{entry.title}</h2>
        <p className="encyclopedia-summary">{entry.summary}</p>
        {(entry.sections || []).map(section => <section key={section.title}><h3>{section.title}</h3><p>{section.body}</p></section>)}
        <CitationList sources={entry.sources || []} />
        {entry.related?.length > 0 && <section className="encyclopedia-related"><h3>Related topics</h3><div>{entry.related.map(topic => <button type="button" key={topic.id || topic.title} onClick={() => openEntry(topic)}>{topic.title || topic}<ArrowRight size={14} /></button>)}</div></section>}
      </article>}

      {answer && <article className="encyclopedia-answer-card" aria-live="polite">
        <div className="encyclopedia-answer-meta"><p>Willow’s answer</p><span>From {answer.sources.length} {answer.sources.length === 1 ? 'source' : 'sources'}</span></div>
        <h2>{answer.question}</h2>
        <p className="encyclopedia-answer-text">{answer.text}</p>
        <CitationList sources={answer.sources} />
      </article>}

      <footer className="encyclopedia-attribution">Article summaries draw on Wikipedia contributors, available under <a href="https://creativecommons.org/licenses/by-sa/4.0/" target="_blank" rel="noreferrer">CC BY-SA</a>. Sources are linked with each entry and answer.</footer>
    </main>
  )
}

function CitationList({ sources }) {
  if (!sources.length) return <p className="encyclopedia-no-sources">No citations were supplied for this entry.</p>
  return <ol className="encyclopedia-citations" aria-label="Sources">{sources.map((source, index) => <li key={source.url || `${source.title}-${index}`}><a href={source.url} target="_blank" rel="noreferrer">{source.title || source.url}<ArrowUpRight size={13} /></a>{source.publisher && <span>{source.publisher}</span>}</li>)}</ol>
}

function safeSources(sources) {
  return (Array.isArray(sources) ? sources : []).filter(source => {
    try { return new URL(source.url).protocol === 'https:' } catch { return false }
  })
}
