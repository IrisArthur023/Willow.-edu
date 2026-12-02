export function GroveIcon({ className = '', size = 30 }) {
  const logoMask = 'url("/grove-logo.svg")'
  return (
    <span
      className={className}
      aria-hidden="true"
      style={{
        display: 'inline-block',
        width: size,
        height: size,
        flexShrink: 0,
        backgroundColor: 'currentColor',
        mask: `${logoMask} center / contain no-repeat`,
        WebkitMask: `${logoMask} center / contain no-repeat`,
      }}
    />
  )
}

export function GroveWordmark({ className = '' }) {
  return (
    <span className={className} role="img" aria-label="Grove, Study plan grow">
      <img src="/grove-logo.svg" alt="" aria-hidden="true" />
      <span>GROVE</span>
    </span>
  )
}
