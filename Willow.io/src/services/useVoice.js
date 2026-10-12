import { useState, useEffect, useRef, useCallback } from 'react'

const SpeechRecognition = typeof window !== 'undefined'
  ? (window.SpeechRecognition || window.webkitSpeechRecognition || null)
  : null

export function useVoice({
  onTranscript,
  language = 'en-US',
  speed = 1.0,
  voiceName = '',
  voiceEngine = 'browser'
} = {}) {
  const [isListening, setIsListening] = useState(false)
  const [micDenied, setMicDenied] = useState(false)
  const [isPlaying, setIsPlaying] = useState(false)
  const [isPaused, setIsPaused] = useState(false)
  const [availableVoices, setAvailableVoices] = useState([])
  const [hasPromptedPrivacy, setHasPromptedPrivacy] = useState(() => {
    return Boolean(localStorage.getItem('willow_voice_privacy_acknowledged'))
  })
  const [showPrivacyNotice, setShowPrivacyNotice] = useState(false)

  const recognitionRef = useRef(null)
  const isPlayingRef = useRef(false)
  const utteranceQueueRef = useRef([])
  const currentChunkIndexRef = useRef(0)

  const hasSpeechSupport = Boolean(SpeechRecognition)
  const hasTtsSupport = typeof window !== 'undefined' && 'speechSynthesis' in window

  // Load available voices
  useEffect(() => {
    if (!hasTtsSupport) return

    function loadVoices() {
      const voices = window.speechSynthesis.getVoices()
      if (voices.length > 0) {
        setAvailableVoices(voices)
      }
    }

    loadVoices()
    if (window.speechSynthesis.onvoiceschanged !== undefined) {
      window.speechSynthesis.onvoiceschanged = loadVoices
    }
  }, [hasTtsSupport])

  // Speech Recognition (Push to Talk)
  const startListening = useCallback(() => {
    if (!hasSpeechSupport) return

    // Privacy notice on first activation
    if (!hasPromptedPrivacy) {
      setShowPrivacyNotice(true)
      localStorage.setItem('willow_voice_privacy_acknowledged', 'true')
      setHasPromptedPrivacy(true)
    }

    if (recognitionRef.current) {
      try {
        recognitionRef.current.abort()
      } catch (_) {}
    }

    try {
      const recog = new SpeechRecognition()
      recog.continuous = false
      recog.interimResults = true
      recog.lang = language || navigator.language || 'en-US'

      recog.onstart = () => {
        setIsListening(true)
        setMicDenied(false)
      }

      recog.onresult = (event) => {
        let transcript = ''
        for (let i = event.resultIndex; i < event.results.length; i++) {
          transcript += event.results[i][0].transcript
        }
        if (onTranscript && transcript) {
          onTranscript(transcript, event.results[event.results.length - 1].isFinal)
        }
      }

      recog.onerror = (event) => {
        if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
          setMicDenied(true)
        }
        setIsListening(false)
      }

      recog.onend = () => {
        setIsListening(false)
      }

      recognitionRef.current = recog
      recog.start()
    } catch (err) {
      console.warn('Speech recognition start error:', err)
      setIsListening(false)
    }
  }, [hasSpeechSupport, hasPromptedPrivacy, language, onTranscript])

  const stopListening = useCallback(() => {
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop()
      } catch (_) {}
    }
    setIsListening(false)
  }, [])

  const toggleListening = useCallback(() => {
    if (isListening) {
      stopListening()
    } else {
      startListening()
    }
  }, [isListening, startListening, stopListening])

  const dismissPrivacyNotice = useCallback(() => {
    setShowPrivacyNotice(false)
  }, [])

  // Text-To-Speech (sentence chunking)
  const stopSpeaking = useCallback(() => {
    if (!hasTtsSupport) return
    window.speechSynthesis.cancel()
    utteranceQueueRef.current = []
    currentChunkIndexRef.current = 0
    isPlayingRef.current = false
    setIsPlaying(false)
    setIsPaused(false)
  }, [hasTtsSupport])

  const pauseSpeaking = useCallback(() => {
    if (!hasTtsSupport || !isPlayingRef.current) return
    window.speechSynthesis.pause()
    setIsPaused(true)
  }, [hasTtsSupport])

  const resumeSpeaking = useCallback(() => {
    if (!hasTtsSupport || !isPlayingRef.current) return
    window.speechSynthesis.resume()
    setIsPaused(false)
  }, [hasTtsSupport])

  const playChunk = useCallback((index) => {
    const queue = utteranceQueueRef.current
    if (!queue || index >= queue.length || !isPlayingRef.current) {
      stopSpeaking()
      return
    }

    currentChunkIndexRef.current = index
    const chunkText = queue[index]
    const utterance = new SpeechSynthesisUtterance(chunkText)
    utterance.rate = Number(speed) || 1.0

    // Match voice preference or fallback to system voice matching language
    const voices = window.speechSynthesis.getVoices()
    let chosenVoice = null
    if (voiceName) {
      chosenVoice = voices.find(v => v.name === voiceName)
    }
    if (!chosenVoice && language) {
      chosenVoice = voices.find(v => v.lang.startsWith(language.slice(0, 2)))
    }
    if (chosenVoice) {
      utterance.voice = chosenVoice
    }

    utterance.onend = () => {
      if (isPlayingRef.current) {
        playChunk(index + 1)
      }
    }

    utterance.onerror = (e) => {
      if (e.error !== 'interrupted' && e.error !== 'canceled') {
        console.warn('Utterance error:', e)
      }
      if (isPlayingRef.current) {
        playChunk(index + 1)
      }
    }

    window.speechSynthesis.speak(utterance)
  }, [language, speed, stopSpeaking, voiceName])

  const speakText = useCallback((text) => {
    if (!hasTtsSupport || !text) return
    stopSpeaking()

    // Split into sentences so browser doesn't cut off long text
    const sentences = text
      .replace(/([.?!])\s*(?=[A-Z0-9])/g, '$1|')
      .split('|')
      .map(s => s.trim())
      .filter(Boolean)

    if (sentences.length === 0) return

    utteranceQueueRef.current = sentences
    currentChunkIndexRef.current = 0
    isPlayingRef.current = true
    setIsPlaying(true)
    setIsPaused(false)

    playChunk(0)
  }, [hasTtsSupport, playChunk, stopSpeaking])

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (recognitionRef.current) {
        try { recognitionRef.current.abort() } catch (_) {}
      }
      if (hasTtsSupport) {
        try { window.speechSynthesis.cancel() } catch (_) {}
      }
    }
  }, [hasTtsSupport])

  return {
    hasSpeechSupport,
    hasTtsSupport,
    isListening,
    micDenied,
    isPlaying,
    isPaused,
    availableVoices,
    showPrivacyNotice,
    toggleListening,
    startListening,
    stopListening,
    dismissPrivacyNotice,
    speakText,
    pauseSpeaking,
    resumeSpeaking,
    stopSpeaking,
    voiceEngine
  }
}
