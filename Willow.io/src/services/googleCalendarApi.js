// Calendar authorization and event data belong to our backend. This module
// contains only the public, non-sensitive color palette used by the planner.
const EVENT_COLORS = {
  '1': { background: 'var(--gcal-1)', foreground: 'var(--gcal-ink)' },
  '2': { background: 'var(--gcal-2)', foreground: 'var(--gcal-ink)' },
  '3': { background: 'var(--gcal-3)', foreground: 'var(--gcal-ink)' },
  '4': { background: 'var(--gcal-4)', foreground: 'var(--gcal-ink)' },
  '5': { background: 'var(--gcal-5)', foreground: 'var(--gcal-ink)' },
  '6': { background: 'var(--gcal-6)', foreground: 'var(--gcal-ink)' },
  '7': { background: 'var(--gcal-7)', foreground: 'var(--gcal-ink)' },
  '8': { background: 'var(--gcal-8)', foreground: 'var(--gcal-ink)' },
  '9': { background: 'var(--gcal-9)', foreground: 'var(--gcal-ink)' },
  '10': { background: 'var(--gcal-10)', foreground: 'var(--gcal-ink)' },
  '11': { background: 'var(--gcal-11)', foreground: 'var(--gcal-ink)' },
}

export async function fetchCalendarColors() {
  return { calendar: {}, event: EVENT_COLORS }
}

