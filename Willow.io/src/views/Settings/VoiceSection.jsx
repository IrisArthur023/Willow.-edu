import React, { useState, useEffect } from 'react'
import { useAuth } from '../../AuthContext'
import { studyApi } from '../../services/studyApi'
import { useVoice } from '../../services/useVoice'
import { Mic, Volume2, ShieldCheck, Save, Check, Server } from 'lucide-react'

const COMMON_LANGUAGES = [
  { code: 'en-US', name: 'English (US)' },
  { code: 'en-GB', name: 'English (UK)' },
  { code: 'es-ES', name: 'Spanish (Español)' },
  { code: 'fr-FR', name: 'French (Français)' },
  { code: 'de-DE', name: 'German (Deutsch)' },
  { code: 'pt-BR', name: 'Portuguese (Português)' },
  { code: 'zh-CN', name: 'Chinese (Mandarin)' },
  { code: 'ja-JP', name: 'Japanese (日本語)' },
  { code: 'hi-IN', name: 'Hindi (हिन्दी)' },
  { code: 'ar-SA', name: 'Arabic (العربية)' },
]

const SPEEDS = [0.8, 1.0, 1.25, 1.5]

export default function VoiceSection() {
  const { user } = useAuth()
  const { availableVoices } = useVoice()
  const [saving, setSaving] = useState(false)
  const [savedSuccess, setSavedSuccess] = useState(false)

  const [showMicButton, setShowMicButton] = useState(true)
  const [showReadAloud, setShowReadAloud] = useState(true)
  const [selectedVoice, setSelectedVoice] = useState('')
  const [speed, setSpeed] = useState(1.0)
  const [language, setLanguage] = useState('en-US')
  const [voiceEngine, setVoiceEngine] = useState('browser')

  const userId = user?.uid || user?.id

  useEffect(() => {
    if (!userId) return
    studyApi.getVoiceSettings(userId).then(settings => {
      if (!settings) return
      if (settings.showMicButton !== undefined) setShowMicButton(settings.showMicButton)
      if (settings.showReadAloud !== undefined) setShowReadAloud(settings.showReadAloud)
      if (settings.voice)       setSelectedVoice(settings.voice)
      if (settings.speed)       setSpeed(settings.speed)
      if (settings.language)    setLanguage(settings.language)
      if (settings.voiceEngine) setVoiceEngine(settings.voiceEngine)
    })
  }, [userId])

  async function handleSave(e) {
    e.preventDefault()
    if (!userId) return
    setSaving(true)
    setSavedSuccess(false)
    try {
      await studyApi.saveVoiceSettings(userId, {
        showMicButton,
        showReadAloud,
        voice: selectedVoice,
        speed: Number(speed),
        language,
        voiceEngine,
      })
      setSavedSuccess(true)
      setTimeout(() => setSavedSuccess(false), 3000)
    } finally {
      setSaving(false)
    }
  }

  return (
    <section className="settings-section-panel">
      <header className="section-panel-header">
        <h2>Voice</h2>
        <p className="section-panel-sub">
          Microphone, read-aloud, language, and speech engine preferences.
        </p>
      </header>

      <form onSubmit={handleSave} className="settings-form">
        {/* Interface toggles */}
        <div className="settings-block">
          <h3>Interface Controls</h3>

          <div className="toggle-setting-row">
            <div className="toggle-info">
              <div className="toggle-title"><Mic size={15} /> Show microphone button</div>
              <p className="toggle-sub">Places the push-to-talk button inside the Learn search box.</p>
            </div>
            <button
              type="button"
              className={`toggle ${showMicButton ? 'on' : ''}`}
              onClick={() => setShowMicButton(v => !v)}
              aria-pressed={showMicButton}
              aria-label="Toggle microphone button"
            ><span /></button>
          </div>

          <div className="toggle-setting-row" style={{ marginTop: 14 }}>
            <div className="toggle-info">
              <div className="toggle-title"><Volume2 size={15} /> Show read-aloud button</div>
              <p className="toggle-sub">Enables the audio reader on study summaries and breakdowns.</p>
            </div>
            <button
              type="button"
              className={`toggle ${showReadAloud ? 'on' : ''}`}
              onClick={() => setShowReadAloud(v => !v)}
              aria-pressed={showReadAloud}
              aria-label="Toggle read aloud button"
            ><span /></button>
          </div>
        </div>

        {/* Audio preferences */}
        <div className="settings-block">
          <h3>Audio &amp; Pronunciation</h3>
          <div className="form-group">
            <label htmlFor="voice-language" className="form-label">Study Language</label>
            <select id="voice-language" className="form-select" value={language} onChange={e => setLanguage(e.target.value)}>
              {COMMON_LANGUAGES.map(l => (
                <option key={l.code} value={l.code}>{l.name}</option>
              ))}
            </select>
          </div>
          <div className="form-row">
            <div className="form-group">
              <label htmlFor="voice-select" className="form-label">Preferred Voice</label>
              <select id="voice-select" className="form-select" value={selectedVoice} onChange={e => setSelectedVoice(e.target.value)}>
                <option value="">Default System Voice</option>
                {availableVoices.map((v, i) => (
                  <option key={`${v.name}-${i}`} value={v.name}>{v.name} ({v.lang})</option>
                ))}
              </select>
            </div>
            <div className="form-group">
              <label htmlFor="speed-select" className="form-label">Reading Speed</label>
              <select id="speed-select" className="form-select" value={speed} onChange={e => setSpeed(Number(e.target.value))}>
                {SPEEDS.map(s => <option key={s} value={s}>{s}x</option>)}
              </select>
            </div>
          </div>
        </div>

        {/* Engine */}
        <div className="settings-block">
          <h3>Voice Engine</h3>
          <div className="form-group">
            <label htmlFor="voice-engine-select" className="form-label">Active Speech Engine</label>
            <select id="voice-engine-select" className="form-select" value={voiceEngine} onChange={e => setVoiceEngine(e.target.value)}>
              <option value="browser">Browser Native — free, client-side, zero latency</option>
              <option value="server">Server Transcription — premium speech service</option>
            </select>
            <p className="field-hint">Browser mode processes speech on your device with no audio transmitted to any server.</p>
          </div>
        </div>

        {/* Privacy */}
        <div className="settings-block">
          <div className="privacy-badge-row">
            <ShieldCheck size={15} className="accent-icon" />
            <span>
              <strong>Voice Privacy Guarantee:</strong> Grove does not record, retain, or store your voice audio. Only submitted text is kept.
            </span>
          </div>
        </div>

        <div className="settings-save-row">
          <button type="submit" className="btn-primary" disabled={saving}>
            <Save size={15} /> {saving ? 'Saving…' : 'Save Voice Preferences'}
          </button>
          {savedSuccess && (
            <span className="save-inline-msg"><Check size={13} /> Preferences updated</span>
          )}
        </div>
      </form>
    </section>
  )
}
