import { useCallback, useEffect, useRef, useState } from 'react'
import { ImagePlus, Trash2, Leaf } from 'lucide-react'
import { useAuth } from '../../AuthContext'
import { featureApi } from '../../services/featureApi'

const seasons = ['spring', 'summer', 'autumn', 'winter']

export default function SeasonalPhotosSection() {
  const { user } = useAuth()
  const uid = user?.uid || user?.id
  const inputRef = useRef(null)
  const [season, setSeason] = useState('spring')
  const [photos, setPhotos] = useState([])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')

  const load = useCallback(async () => {
    if (!uid) return
    try { setPhotos(await featureApi.listPhotos(uid, season)) }
    catch (requestError) { setError(requestError.message) }
  }, [uid, season])
  useEffect(() => { load() }, [load])

  async function upload(event) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    setBusy(true); setError(''); setMessage('')
    try { await featureApi.uploadPhoto(uid, season, file); await load(); setMessage('Photo added to your seasonal collection.') }
    catch (requestError) { setError(requestError.message) }
    finally { setBusy(false) }
  }

  async function remove(photo) {
    setError('')
    try { await featureApi.deletePhoto(uid, photo.id); await load() }
    catch (requestError) { setError(requestError.message) }
  }

  return (
    <section className="settings-section-panel seasonal-photos-section">
      <header className="section-panel-header"><h2>Your seasonal photos</h2><p className="section-panel-sub">Choose the scenes Grove uses behind your calendar. Add up to 12 photos for each season.</p></header>
      <div className="settings-block"><div className="season-photo-intro"><Leaf size={17} /><p>Photos are resized before upload. If a season has no photos, Grove uses a quiet color gradient.</p></div>
        <div className="season-photo-tabs" role="tablist" aria-label="Choose season">{seasons.map(value => <button type="button" role="tab" key={value} aria-selected={season === value} className={season === value ? 'active' : ''} onClick={() => setSeason(value)}>{value[0].toUpperCase() + value.slice(1)}</button>)}</div>
        {error && <p role="alert" className="auth-error">{error}</p>}{message && <p role="status" className="section-note">{message}</p>}
        <div className="season-photo-grid">{photos.map(photo => <figure key={photo.id} className="season-photo-item"><img src={photo.src || photo.url} alt={photo.label || `${season} calendar background`} loading="lazy" /><figcaption>{photo.label || photo.filename || `${season} photo`}<button type="button" aria-label={`Remove ${photo.label || 'season photo'}`} onClick={() => remove(photo)}><Trash2 size={15} /></button></figcaption></figure>)}
          {photos.length < 12 && <button type="button" className="season-photo-add" onClick={() => inputRef.current?.click()} disabled={busy}><ImagePlus size={22} /><span>{busy ? 'Preparing photo…' : 'Add a photo'}</span><small>{photos.length} of 12</small></button>}
        </div>
        <input ref={inputRef} type="file" accept="image/*" hidden onChange={upload} />
      </div>
    </section>
  )
}
