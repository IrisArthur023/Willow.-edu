import { describe, expect, it } from 'vitest'
import { authErrorMessage } from './authErrors'

describe('auth error messages', () => {
  it('explains when the configured backend cannot be reached', () => {
    expect(authErrorMessage({ code: 'NETWORK_ERROR' })).toMatch(/backend is running/i)
  })
  it('gives a sign-in specific message for rejected credentials', () => {
    expect(authErrorMessage({ status: 401 }, 'signin')).toMatch(/did not match/i)
  })
  it('preserves readable backend signup validation errors', () => {
    expect(authErrorMessage({ status: 422, message: 'Password is too short.' }, 'signup')).toBe('Password is too short.')
  })
})
