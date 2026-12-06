import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import HomeView from './HomeView'

vi.mock('../AuthContext', () => ({ useAuth: () => ({ user: { id: 'student-1', displayName: 'Ari Grove' } }) }))
vi.mock('../services/studyApi', () => ({ studyApi: { getTasks: vi.fn(async () => []), getEvents: vi.fn(async () => []), getSessions: vi.fn(async () => []), getNotes: vi.fn(async () => []), getPods: vi.fn(async () => []) } }))
vi.mock('../services/featureApi', () => ({ featureApi: { list: vi.fn(async () => []) } }))
vi.mock('wouter', () => ({
  Link: ({ href, children, ...props }) => <a href={href} {...props}>{children}</a>,
  useLocation: () => ['', () => {}],
}))

afterEach(cleanup)

describe('planner dashboard', () => {
  it('renders the welcome, task list, and study actions', () => {
    render(<HomeView />)
    expect(screen.getByRole('heading', { name: /Ari Grove|Ari/i })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Tasks by due date' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /new task/i })).toBeInTheDocument()
    expect(screen.getByRole('search')).toBeInTheDocument()
  })
})
