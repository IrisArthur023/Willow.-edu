import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import AuthPage from './AuthPage'

const mocks = vi.hoisted(() => ({
  signIn: vi.fn(), signUp: vi.fn(), signInGoogle: vi.fn(), continueAsGuest: vi.fn(),
  login: vi.fn(), setLocation: vi.fn(),
}))
vi.mock('./AuthContext', () => ({ useAuth: () => ({ login: mocks.login }) }))
vi.mock('./services/api', () => ({ authApi: {
  signIn: mocks.signIn, signUp: mocks.signUp, signInGoogle: mocks.signInGoogle, continueAsGuest: mocks.continueAsGuest,
} }))
vi.mock('wouter', () => ({ useLocation: () => ['', mocks.setLocation] }))
vi.mock('@react-oauth/google', () => ({ GoogleOAuthProvider: ({ children }) => children, GoogleLogin: () => <button type="button">Google sign-in</button> }))

afterEach(() => { cleanup(); vi.clearAllMocks() })

describe('GROVE account screen', () => {
  it('submits signup details to the backend and continues onboarding', async () => {
    mocks.signUp.mockResolvedValue({ token: 'session-token', user: { id: 'student-1', email: 'new@example.com' } })
    render(<AuthPage />)
    fireEvent.click(screen.getByRole('button', { name: 'Create an account' }))
    fireEvent.change(screen.getByRole('textbox', { name: 'Name' }), { target: { value: 'New Student' } })
    fireEvent.change(screen.getByLabelText(/What will you use Grove for/), { target: { value: 'study_tracking' } })
    fireEvent.change(screen.getByRole('textbox', { name: 'Email' }), { target: { value: ' New@Example.com ' } })
    fireEvent.change(screen.getByPlaceholderText('At least 12 characters'), { target: { value: 'long-enough-password' } })
    fireEvent.submit(screen.getByPlaceholderText('At least 12 characters').closest('form'))
    await waitFor(() => expect(mocks.setLocation).toHaveBeenCalledWith('/welcome'))
    expect(mocks.signUp).toHaveBeenCalledWith('new@example.com', 'long-enough-password', 'New Student', 'study_tracking')
    expect(mocks.login).toHaveBeenCalledWith({ token: 'session-token', user: { id: 'student-1', email: 'new@example.com' } })
    expect(mocks.setLocation).toHaveBeenCalledWith('/welcome')
  })

  it('shows a clear service message when authentication cannot reach the backend', async () => {
    mocks.signIn.mockRejectedValue({ code: 'NETWORK_ERROR' })
    render(<AuthPage />)
    fireEvent.change(screen.getByRole('textbox', { name: 'Email' }), { target: { value: 'student@example.com' } })
    fireEvent.change(screen.getByPlaceholderText('Your password'), { target: { value: 'password' } })
    fireEvent.submit(screen.getByPlaceholderText('Your password').closest('form'))
    expect(await screen.findByRole('alert')).toHaveTextContent(/could not reach the account service/i)
  })
})
