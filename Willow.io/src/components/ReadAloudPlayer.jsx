import React from 'react'
import { Volume2, Play, Pause, Square } from 'lucide-react'

const SPEEDS = [0.8, 1.0, 1.25, 1.5]

export default function ReadAloudPlayer({
  text,
  isPlaying,
  isPaused,
  speed = 1.0,
  onPlay,
  onPause,
  onResume,
  onStop,
  onSpeedChange,
  visible = true
}) {
  if (!visible || !text) return null

  return (
    <div className="read-aloud-player" role="region" aria-label="Read aloud audio controls">
      <div className="player-brand">
        <Volume2 size={16} className={`speaker-icon ${isPlaying ? 'active' : ''}`} />
        <span className="player-label">Read aloud</span>
      </div>

      <div className="player-controls">
        {!isPlaying ? (
          <button
            type="button"
            className="player-btn"
            onClick={() => onPlay(text)}
            title="Play summary"
            aria-label="Play summary aloud"
          >
            <Play size={14} />
          </button>
        ) : isPaused ? (
          <button
            type="button"
            className="player-btn"
            onClick={onResume}
            title="Resume"
            aria-label="Resume reading"
          >
            <Play size={14} />
          </button>
        ) : (
          <button
            type="button"
            className="player-btn"
            onClick={onPause}
            title="Pause"
            aria-label="Pause reading"
          >
            <Pause size={14} />
          </button>
        )}

        {isPlaying && (
          <button
            type="button"
            className="player-btn"
            onClick={onStop}
            title="Stop"
            aria-label="Stop reading"
          >
            <Square size={13} />
          </button>
        )}

        {/* Speed Selector */}
        <div className="speed-selector" aria-label="Playback speed">
          {SPEEDS.map((s) => (
            <button
              key={s}
              type="button"
              className={`speed-chip ${speed === s ? 'active' : ''}`}
              onClick={() => onSpeedChange && onSpeedChange(s)}
            >
              {s}x
            </button>
          ))}
        </div>
      </div>
    </div>
  )
}
