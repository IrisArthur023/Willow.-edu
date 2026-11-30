import { useState } from 'react'
import { Search, Sparkles, ArrowUpRight, Compass } from 'lucide-react'
import { featureApi } from '../../services/featureApi'
import '../featureStyles.css'
import './encyclopedia.css'

export default function EncyclopediaView() {
  const [query, setQuery] = useState('')
  const [results, setResults] = useState([])
  const [entry, setEntry] = useState(null)
  const [question, setQuestion] = useState('')
  const [answer, setAnswer] = useState(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [searched, setSearched] = useState(false)

  async function search(event) {
    event.preventDefault()
    const value = query.trim()
    if (!value) return
    setBusy(true); setError(''); setEntry(null); setSearched(true)
    try { setResults(await featureApi.searchEncyclopedia(value)) }
    catch (requestError) { setResults([]); setError(requestError.message) }
    finally { setBusy(false) }
  }

  async function openEntry(result) {
    setBusy(true); setError(''); setAnswer(null)
    try {
      const value = await featureApi.getEncyclopediaEntry(result.id || result.title)
      if (!value) { setEntry(null); setError('No encyclopedia entry was found for that topic.') }
      else setEntry({ ...value, sources: safeSources(value.sources) })
    } catch (requestError) { setError(requestError.message) }
    finally { setBusy(false) }
  }

  async function ask(event) {
    event.preventDefault()
    if (!question.trim()) return
    setBusy(true); setError(''); setAnswer(null)
    try {
      const result = await featureApi.askEncyclopedia(question.trim())
      const sources = safeSources(result.sources)
      setAnswer(result.answer && sources.length ? { text: result.answer, sources } : null)
      if (!result.answer || sources.length === 0) setError('A sourced answer was not found for this question.')
    } catch (requestError) { setError(requestError.message) }
    finally { setBusy(false) }
  }

  return (
    <main className="feature-page encyclopedia-page">
      <header className="feature-header"><div><p className="feature-eyebrow">A FIELD GUIDE TO EVERYTHING</p><h1>Follow your curiosity.</h1><p>Find the ideas that make the world feel a little more connected.</p></div><div className="feature-header-icon"><Compass /></div></header>
      {featureApi.mockMode && <p className="feature-mode-note">Encyclopedia endpoints are in preview mode. No article is fabricated when search has no results.</p>}
      <form className="encyclopedia-search" onSubmit={search}><Search size={19} /><input aria-label="Search encyclopedia topics" placeholder="What have you been wondering about?" value={query} onChange={event => setQuery(event.target.value)} /><button type="submit" disabled={busy}>{busy ? 'Searching…' : 'Search'}</button></form>
      {error && <p className="feature-error" role="status">{error}</p>}
      {searched && !busy && !error && results.length === 0 && <p className="encyclopedia-not-found">No entry found for “{query}”. Try another topic.</p>}
      {results.length > 0 && !entry && <section className="encyclopedia-results" aria-label="Search results">{results.map(result => <button type="button" className="encyclopedia-result" key={result.id || result.title} onClick={() => openEntry(result)}><span><strong>{result.title}</strong><small>{result.summary || 'Open this topic to explore the entry.'}</small></span><ArrowUpRight size={17} /></button>)}</section>}
      {entry && <article className="encyclopedia-entry"><p className="feature-eyebrow">ENCYCLOPEDIA ENTRY</p><h2>{entry.title}</h2><p className="encyclopedia-summary">{entry.summary}</p>{(entry.sections || []).map(section => <section key={section.title}><h3>{section.title}</h3><p>{section.body}</p></section>)}<CitationList sources={entry.sources || []} />{entry.related?.length > 0 && <section className="encyclopedia-related"><h3>Related topics</h3><div>{entry.related.map(topic => <button type="button" key={topic.id || topic.title} onClick={() => openEntry(topic)}>{topic.title || topic}</button>)}</div></section>}</article>}
      <section className="encyclopedia-ask"><div className="encyclopedia-ask-heading"><Sparkles size={18} /><div><p className="feature-eyebrow">ASK GROVE</p><h2>A question of your own?</h2></div></div><form onSubmit={ask}><label htmlFor="encyclopedia-question">Ask about a topic from your reading</label><textarea id="encyclopedia-question" rows={3} maxLength={500} value={question} onChange={event => setQuestion(event.target.value)} placeholder="How do pollinators help a forest thrive?" /><button type="submit" className="feature-primary-button" disabled={busy}>{busy ? 'Looking for sources…' : 'Find a sourced answer'} <ArrowUpRight size={16} /></button></form>{answer && <div className="encyclopedia-answer"><p>{answer.text}</p><CitationList sources={answer.sources} /></div>}</section>
      <footer className="encyclopedia-attribution">Article summaries draw on Wikipedia contributors, available under <a href="https://creativecommons.org/licenses/by-sa/4.0/" target="_blank" rel="noreferrer">CC BY-SA</a>. Sources are linked with each entry and answer.</footer>
    </main>
  )
}

function CitationList({ sources }) {
  if (!sources.length) return <p className="encyclopedia-no-sources">No citations were supplied for this entry.</p>
  return <ul className="encyclopedia-citations" aria-label="Sources">{sources.map((source, index) => <li key={source.url || `${source.title}-${index}`}><a href={source.url} target="_blank" rel="noreferrer">{source.title || source.url} <ArrowUpRight size={13} /></a></li>)}</ul>
}

function safeSources(sources) {
  return (Array.isArray(sources) ? sources : []).filter(source => {
    try { return new URL(source.url).protocol === 'https:' } catch { return false }
  })
}
