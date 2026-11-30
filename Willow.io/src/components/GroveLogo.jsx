export function GroveIcon({ className = '', size = 30 }) {
  return (
    <svg className={className} width={size} height={size} viewBox="0 0 32 32" fill="none" aria-hidden="true">
      <circle cx="16" cy="16" r="14.5" stroke="currentColor" strokeWidth="1.15" />
      <path d="M16 22V12m0 4c-4.2-.2-6-2.4-6.5-5.5 3.7-.1 6 1.4 6.5 5.5Zm0-2c.2-3.8 2.4-5.7 5.6-6.2.1 3.6-1.4 5.8-5.6 6.2Z" stroke="currentColor" strokeWidth="1.15" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M12.5 22h7" stroke="currentColor" strokeWidth="1.15" strokeLinecap="round" />
    </svg>
  )
}

export function GroveWordmark({ className = '' }) {
  return (
    <svg className={className} width="100" height="31" viewBox="0 0 100 31" fill="none" role="img" aria-label="Grove, Study plan grow">
      <g fill="none" stroke="currentColor" strokeWidth=".85" strokeLinejoin="round">
        <text x="1" y="23" fill="currentColor" stroke="none" fontFamily="Inter, sans-serif" fontSize="20" fontWeight="600" letterSpacing="2">GR</text>
        <circle cx="44" cy="16" r="9.4" />
        <path d="M44 21V11m0 4c-3.4-.2-4.9-1.9-5.3-4.5 3-.1 4.9 1.2 5.3 4.5Zm0-1.6c.2-3.1 1.9-4.7 4.5-5 .1 2.9-1.1 4.6-4.5 5Z" strokeLinecap="round" />
        <text x="58" y="23" fill="currentColor" stroke="none" fontFamily="Inter, sans-serif" fontSize="20" fontWeight="600" letterSpacing="2">VE</text>
      </g>
      <text x="1" y="30" fill="currentColor" fontFamily="Inter, sans-serif" fontSize="6.5" letterSpacing="1.1">STUDY, PLAN, GROW.</text>
    </svg>
  )
}
