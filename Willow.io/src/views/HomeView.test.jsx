import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import HomeView from './HomeView'

vi.mock('../AuthContext', () => ({ useAuth: () => ({ user: { id: 'student-1', displayName: 'Ari Grove' } }) }))
vi.mock('../services/studyApi', () => ({ studyApi: { getTasks: vi.fn(async () => []), getEvents: vi.fn(async () => []), getNotes: vi.fn(async () => []), getPods: vi.fn(async () => []) } }))
vi.mock('../services/featureApi', () => ({ featureApi: { list: vi.fn(async () => []) } }))
vi.mock('wouter', () => ({ Link: ({ href, children, ...props }) => <a href={href} {...props}>{children}</a> }))

afterEach(cleanup)

describe('planner dashboard', () => {
  it('renders the Grove welcome, daily planner, and weekly planning cards', () => {
    render(<HomeView />)
    expect(screen.getByRole('heading', { name: /make space/i })).toBeInTheDocument()
    expect(screen.getByText('Study, plan, grow.')).toBeInTheDocument()
    expect(screen.getByText(/today, in view/i)).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'This week' })).toBeInTheDocument()
  })
})
