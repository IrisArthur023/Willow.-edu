import { describe, expect, it } from 'vitest'
import { calendarConnectionReducer, initialCalendarState } from './connectionState'

describe('calendar connection state machine', () => {
  it('moves through connect and sync states', () => {
    const connected = calendarConnectionReducer(initialCalendarState, { type: 'CONNECT_SUCCESS', lastSyncedAt: 'now' })
    expect(connected.status).toBe('connected')
    expect(connected.lastSyncedAt).toBe('now')
    expect(calendarConnectionReducer(connected, { type: 'SYNC_START' }).status).toBe('syncing')
    expect(calendarConnectionReducer(connected, { type: 'TOKEN_EXPIRED' }).status).toBe('token_expired')
  })
  it('returns to a disconnected state after cancel or disconnect', () => {
    expect(calendarConnectionReducer(initialCalendarState, { type: 'CONNECT_CANCELLED' }).error).toMatch(/wasn’t completed/)
    expect(calendarConnectionReducer({ status: 'connected', lastSyncedAt: 'now' }, { type: 'DISCONNECTED' })).toEqual({ status: 'disconnected', lastSyncedAt: null, error: null })
  })
})
