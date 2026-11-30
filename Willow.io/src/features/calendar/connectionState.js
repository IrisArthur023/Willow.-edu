export const initialCalendarState = { status: 'checking', lastSyncedAt: null, error: null }

export function calendarConnectionReducer(state = initialCalendarState, action) {
  switch (action.type) {
    case 'CONNECT_START': return { ...state, status: 'connecting', error: null }
    case 'CONNECT_SUCCESS': return { ...state, status: 'connected', lastSyncedAt: action.lastSyncedAt || state.lastSyncedAt, error: null }
    case 'CONNECT_CANCELLED': return { ...state, status: 'disconnected', error: action.message || 'Calendar connection wasn’t completed. You can try again whenever you like.' }
    case 'CONNECT_FAILED': return { ...state, status: 'disconnected', error: action.message || 'Could not connect to Google Calendar.' }
    case 'SYNC_START': return { ...state, status: 'syncing', error: null }
    case 'SYNC_SUCCESS': return { ...state, status: 'connected', lastSyncedAt: action.lastSyncedAt || new Date().toISOString(), error: null }
    case 'SYNC_FAILED': return { ...state, status: 'sync_failed', error: action.message || 'Sync failed. Try again.' }
    case 'TOKEN_EXPIRED': return { ...state, status: 'token_expired', error: action.message || 'Calendar access expired. Reconnect to sync again.' }
    case 'DISCONNECTED': return { status: 'disconnected', lastSyncedAt: null, error: null }
    case 'CONNECTION_CHECK_FAILED': return { ...state, status: 'disconnected', error: action.message || 'Calendar status is unavailable.' }
    default: return state
  }
}
