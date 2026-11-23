import { useState } from 'react'

const TINTS = ['#dcbe82', '#94bf9e', '#c0a4d8', '#8fb1c9', '#d6a08f', '#b8c98f']

function initials(name) {
  const parts = String(name || '').trim().split(/[\s._-]+/).filter(Boolean)
  if (!parts.length) return 'W'
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return (parts[0][0] + parts[1][0]).toUpperCase()
}

function tintFor(name) {
  let hash = 0
  for (const ch of String(name || '')) hash = (hash * 31 + ch.charCodeAt(0)) % 9973
  return TINTS[hash % TINTS.length]
}

export default function Avatar({ user, src, size = 32, className = '' }) {
  const name = user?.username || user?.displayName || user?.name || user?.email || ''
  const image = src ?? user?.avatar ?? user?.photoURL ?? null
  const [failedSrc, setFailedSrc] = useState(null)
  const showImage = image && image !== failedSrc

  return (
    <span
      className={`avatar${className ? ` ${className}` : ''}`}
      style={{
        width: size,
        height: size,
        background: showImage ? undefined : tintFor(name),
        fontSize: Math.max(9, Math.round(size * 0.38)),
      }}
    >
      {showImage ? (
        <img src={image} alt="" onError={() => setFailedSrc(image)} />
      ) : (
        <span aria-hidden="true">{initials(name)}</span>
      )}
    </span>
  )
}
