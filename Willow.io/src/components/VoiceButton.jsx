import React from 'react'
import { Mic } from 'lucide-react'

export default function VoiceButton({
  isListening,
  hasSpeechSupport,
  micDenied,
  showPrivacyNotice,
  onToggle,
  onDismissPrivacy,
  visible = true
}) {
  if (!hasSpeechSupport || !visible) {
    return null
  }

  return (
    <div className="voice-btn-container">
      <button
        type="button"
        id="voice-speak-btn"
        className={`voice-mic-btn ${isListening ? 'listening' : ''}`}
        onClick={onToggle}
        aria-label={isListening ? 'Stop listening' : 'Speak to Willow'}
        title={isListening ? 'Listening… Click to stop' : 'Speak'}
      >
        <Mic size={17} className="mic-icon" />
        {isListening && <span className="mic-pulse-dot" aria-hidden="true" />}
      </button>

      {/* Quiet permission denial notice */}
      {micDenied && (
        <p className="voice-quiet-notice" role="status">
          Microphone is off. You can turn it on in your browser settings.
        </p>
      )}

      {/* One-time plain speech privacy note */}
      {showPrivacyNotice && (
        <div className="voice-privacy-popover" role="dialog" aria-label="Speech privacy note">
          <p>
            Your browser's speech feature may send your voice to its provider (Google, in Chrome) to turn it into text. Willow does not record or store your voice.
          </p>
          <button type="button" className="voice-dismiss-btn" onClick={onDismissPrivacy}>
            Understood
          </button>
        </div>
      )}
    </div>
  )
}
