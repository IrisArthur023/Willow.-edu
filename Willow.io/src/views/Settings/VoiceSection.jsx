import React from 'react'
import AccountVoiceView from '../AccountVoiceView'

// Thin wrapper that embeds the existing voice settings
export default function VoiceSection() {
  return (
    <section className="settings-section-panel">
      <AccountVoiceView embedded />
    </section>
  )
}
