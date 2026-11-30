import { useCallback, useEffect, useState } from 'react'
import { BriefcaseBusiness, Plus, Download, ArrowUpRight, CalendarDays, Sparkles } from 'lucide-react'
import { useAuth } from '../../AuthContext'
import { featureApi } from '../../services/featureApi'
import './career.css'

const lanes = ['Interested', 'Applied', 'Interview', 'Offer']

export default function CareerView() {
  const { user } = useAuth()
  const uid = user?.uid || user?.id
  const [data, setData] = useState({ portfolio: [], skills: [], applications: [], contacts: [] })
  const [entry, setEntry] = useState({ kind: 'portfolio', title: '', category: 'Project', learned: '', date: '' })
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  const load = useCallback(async () => {
    if (!uid) return
    try {
      const [portfolio, skills, applications, contacts] = await Promise.all([
        featureApi.list(uid, 'portfolio'), featureApi.list(uid, 'skills'),
        featureApi.list(uid, 'applications'), featureApi.list(uid, 'contacts'),
      ])
      setData({ portfolio, skills, applications, contacts })
    } catch (requestError) { setError(requestError.message) }
  }, [uid])

  useEffect(() => { load() }, [load])

  async function addEntry(event) {
    event.preventDefault()
    if (!entry.title.trim()) return
    setSaving(true)
    setError('')
    try {
      await featureApi.create(uid, entry.kind, {
        title: entry.title.trim(), category: entry.category,
        learned: entry.learned.trim(), date: entry.kind === 'portfolio' ? entry.date || null : undefined,
        dueAt: entry.kind === 'applications' ? entry.date || null : undefined,
        followUpAt: entry.kind === 'contacts' ? entry.date || null : undefined,
        status: entry.kind === 'applications' ? 'Interested' : entry.kind === 'skills' ? 'Learning' : undefined,
      })
      setEntry({ ...entry, title: '', learned: '' })
      await load()
    } catch (requestError) { setError(requestError.message) }
    finally { setSaving(false) }
  }

  async function moveApplication(application, status) {
    try {
      await featureApi.update(uid, 'applications', application.id, { status })
      await load()
    } catch (requestError) { setError(requestError.message) }
  }

  const readiness = [
    ['Project', data.portfolio.some(item => item.category === 'Project')],
    ['Work experience', data.portfolio.some(item => item.category === 'Work experience')],
    ['Leadership', data.portfolio.some(item => item.category === 'Leadership')],
  ]

  return (
    <main className="feature-page career-page">
      <header className="feature-header"><div><p className="feature-eyebrow">YOUR NEXT CHAPTER</p><h1>Career, at your pace.</h1><p>Collect the experiences and evidence that show what you can do.</p></div><div className="feature-header-icon"><BriefcaseBusiness /></div></header>
      {featureApi.mockMode && <p className="feature-mode-note">Preview data is stored on this device. Connect your backend when the career endpoints are ready.</p>}
      {error && <p className="feature-error" role="alert">{error}</p>}
      <div className="career-top-grid">
        <section className="feature-card readiness-card"><div className="feature-card-title"><div><p className="feature-eyebrow">READINESS CHECK</p><h2>A few foundations</h2></div><Sparkles size={19} /></div><p className="feature-card-intro">Build proof of your experience one piece at a time.</p><ul className="readiness-list">{readiness.map(([label, ready]) => <li key={label}><span className={`readiness-dot${ready ? ' ready' : ''}`} aria-hidden="true" />{label}<span>{ready ? 'Added' : 'A next step'}</span></li>)}</ul></section>
        <section className="feature-card career-add-card"><div className="feature-card-title"><div><p className="feature-eyebrow">KEEP A RECORD</p><h2>Add an experience</h2></div><Plus size={19} /></div><form className="career-entry-form" onSubmit={addEntry}><label>Type<select value={entry.kind} onChange={event => setEntry({ ...entry, kind: event.target.value })}><option value="portfolio">Portfolio experience</option><option value="applications">Application</option><option value="skills">Skill</option><option value="contacts">Contact</option></select></label>{entry.kind === 'portfolio' && <label>Category<select value={entry.category} onChange={event => setEntry({ ...entry, category: event.target.value })}>{['Project', 'Work experience', 'Certificate', 'Leadership', 'Volunteering'].map(value => <option key={value}>{value}</option>)}</select></label>}<label>{entry.kind === 'applications' ? 'Role or organisation' : entry.kind === 'contacts' ? 'Name and organisation' : 'Title'}<input value={entry.title} onChange={event => setEntry({ ...entry, title: event.target.value })} maxLength={120} required /></label>{entry.kind === 'portfolio' && <label>What did you learn?<textarea value={entry.learned} onChange={event => setEntry({ ...entry, learned: event.target.value })} rows={2} maxLength={500} /></label>}<label>{entry.kind === 'contacts' ? 'Follow-up date' : entry.kind === 'applications' ? 'Next step date' : 'Date'}<input type="date" value={entry.date} onChange={event => setEntry({ ...entry, date: event.target.value })} /></label><button className="feature-primary-button" type="submit" disabled={saving}>{saving ? 'Saving…' : 'Save to my Grove'} <ArrowUpRight size={16} /></button></form></section>
      </div>

      <section className="feature-section"><div className="feature-section-heading"><div><p className="feature-eyebrow">YOUR PORTFOLIO</p><h2>Experience worth remembering</h2></div><button className="feature-quiet-button" type="button" onClick={() => { const lines = data.portfolio.map(item => `• ${item.title}${item.learned ? ` — ${item.learned}` : ''}`); const blob = new Blob([lines.join('\n')], { type: 'text/plain' }); const href = URL.createObjectURL(blob); const a = document.createElement('a'); a.href = href; a.download = 'grove-cv-points.txt'; a.click(); URL.revokeObjectURL(href) }}><Download size={15} /> Export CV points</button></div>
        {data.portfolio.length ? <div className="career-portfolio-grid">{data.portfolio.map(item => <article className="feature-card portfolio-entry" key={item.id}><span className="portfolio-category">{item.category || 'Experience'}</span><h3>{item.title}</h3>{item.date && <p className="portfolio-date"><CalendarDays size={13} /> {item.date}</p>}{item.learned && <p className="portfolio-learned">“{item.learned}”</p>}</article>)}</div> : <p className="feature-empty">Your experiences will collect here. Start with a class project, volunteer role, or something you’ve learned on the job.</p>}
      </section>

      <section className="feature-section"><div className="feature-section-heading"><div><p className="feature-eyebrow">APPLICATIONS</p><h2>Keep opportunities in view</h2></div></div><div className="application-board">{lanes.map(lane => <div className="application-lane" key={lane}><h3>{lane}<span>{data.applications.filter(item => item.status === lane).length}</span></h3>{data.applications.filter(item => item.status === lane).map(item => <article className="application-card" key={item.id}><strong>{item.title}</strong>{item.date && <small>{item.date}</small>}<select aria-label={`Move ${item.title} to stage`} value={item.status || 'Interested'} onChange={event => moveApplication(item, event.target.value)}>{lanes.map(stage => <option key={stage}>{stage}</option>)}</select></article>)}</div>)}</div></section>
      <section className="feature-section career-lower-grid"><div className="feature-card"><p className="feature-eyebrow">SKILLS</p><h2>Strengths in progress</h2>{data.skills.length ? data.skills.map(skill => <label className="career-simple-row" key={skill.id}>{skill.title}<select aria-label={`Progress for ${skill.title}`} value={skill.status || 'Learning'} onChange={async event => { try { await featureApi.update(uid, 'skills', skill.id, { status: event.target.value }); await load() } catch (requestError) { setError(requestError.message) } }}>{['Learning', 'Practising', 'Proof ready'].map(status => <option key={status}>{status}</option>)}</select></label>) : <p className="feature-empty">Track skills as Learning, Practising, or Proof ready.</p>}</div><div className="feature-card"><p className="feature-eyebrow">PEOPLE WHO HELP YOU GROW</p><h2>Contacts & follow-ups</h2>{data.contacts.length ? data.contacts.map(contact => <p className="career-simple-row" key={contact.id}>{contact.title}<span>{contact.followUpAt || 'Follow up when ready'}</span></p>) : <p className="feature-empty">Keep mentors, peers, and follow-up dates close at hand.</p>}</div></section>
      <p className="feature-endnote">A meaningful next step is enough for today.</p>
    </main>
  )
}
