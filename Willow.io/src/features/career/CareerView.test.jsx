import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import CareerView from './CareerView'

const state = { portfolio: [], skills: [], applications: [], contacts: [] }
vi.mock('../../AuthContext', () => ({ useAuth: () => ({ user: { id: 'student-1' } }) }))
vi.mock('../../services/featureApi', () => ({ featureApi: {
  mockMode: false,
  list: vi.fn(async (_uid, name) => state[name] || []),
  create: vi.fn(async (_uid, name, item) => { state[name] = [{ id: 'new-1', ...item }, ...(state[name] || [])] }),
  update: vi.fn(async (_uid, name, id, patch) => { state[name] = state[name].map(item => item.id === id ? { ...item, ...patch } : item) }),
} }))

afterEach(() => { cleanup(); Object.keys(state).forEach(key => { state[key] = [] }) })

describe('career readiness and applications', () => {
  it('shows the three readiness foundations', async () => {
    render(<CareerView />)
    expect((await screen.findAllByText('Work experience')).length).toBeGreaterThan(0)
    expect(screen.getByText('Leadership', { selector: 'li' })).toBeInTheDocument()
    expect(screen.getByText('Project', { selector: 'li' })).toBeInTheDocument()
    expect(screen.getAllByText('A next step')).toHaveLength(3)
  })

  it('creates an application and moves it across the board', async () => {
    render(<CareerView />)
    fireEvent.change(screen.getByLabelText('Type'), { target: { value: 'applications' } })
    fireEvent.change(screen.getByLabelText('Role or organisation'), { target: { value: 'Library assistant' } })
    fireEvent.click(screen.getByRole('button', { name: /save to my grove/i }))
    expect(await screen.findByText('Library assistant')).toBeInTheDocument()
    const stage = await screen.findByLabelText('Move Library assistant to stage')
    expect(stage).toHaveValue('Interested')
    fireEvent.change(stage, { target: { value: 'Applied' } })
    await waitFor(() => expect(screen.getByLabelText('Move Library assistant to stage')).toHaveValue('Applied'))
  })
})
