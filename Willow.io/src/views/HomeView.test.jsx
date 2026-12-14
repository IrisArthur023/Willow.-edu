import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import HomeView from './HomeView'

const mockState = vi.hoisted(() => ({
  appTasks: [],
  googleToken: null,
  googleItems: [],
  updateTask: vi.fn(async (uid, id, patch) => ({ id, ...patch })),
}))

vi.mock('../AuthContext', () => ({ useAuth: () => ({ user: { id: 'student-1', displayName: 'Ari Grove' } }) }))
vi.mock('../services/studyApi', () => ({
  studyApi: {
    getTasks: vi.fn(async () => mockState.appTasks),
    getEvents: vi.fn(async () => []),
    getSessions: vi.fn(async () => []),
    getNotes: vi.fn(async () => []),
    getPods: vi.fn(async () => []),
    updateTask: mockState.updateTask,
    google: {
      getTasksAccessToken: vi.fn(async () => mockState.googleToken),
      disconnectTasks: vi.fn(async () => ({ connected: false })),
    },
  },
}))
vi.mock('../services/featureApi', () => ({ featureApi: { list: vi.fn(async () => []) } }))
vi.mock('wouter', () => ({
  Link: ({ href, children, ...props }) => <a href={href} {...props}>{children}</a>,
  useLocation: () => ['', () => {}],
}))

afterEach(() => {
  cleanup()
  vi.stubGlobal('fetch', undefined)
  mockState.appTasks = []
  mockState.googleToken = null
  mockState.googleItems = []
  mockState.updateTask.mockClear()
  try { window.sessionStorage.clear() } catch { /* ignore */ }
})

describe('planner dashboard', () => {
  it('renders the welcome, study actions, and Google Tasks connect prompt', async () => {
    render(<HomeView />)
    expect(screen.getByRole('heading', { name: /Good morning, Ama/i })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /new task/i })).toBeInTheDocument()
    expect(await screen.findByRole('button', { name: /connect google tasks/i })).toBeInTheDocument()
  })

  it('shows Google tasks with a badge and does not toggle them, while app tasks still toggle', async () => {
    const todayKey = new Date().toISOString().slice(0, 10)
    mockState.appTasks = [{ id: 'app-1', title: 'App task', status: 'not_started', dueAt: todayKey }]
    mockState.googleToken = { accessToken: 'tok', expiresAt: new Date(Date.now() + 3600_000).toISOString() }
    mockState.googleItems = [
      { id: 'g1', title: 'Google task', status: 'needsAction', due: `${todayKey}T00:00:00.000Z` },
    ]
    vi.stubGlobal('fetch', vi.fn(async () => ({
      ok: true,
      status: 200,
      json: async () => ({ items: mockState.googleItems }),
    })))

    render(<HomeView />)

    const googleTitle = await screen.findByText('Google task')
    expect(googleTitle).toBeInTheDocument()
    expect(screen.getByText('G')).toBeInTheDocument()

    const googleToggle = screen.getByRole('button', { name: /toggle google task/i })
    expect(googleToggle).toHaveAttribute('aria-disabled', 'true')
    expect(googleToggle).toHaveAttribute('title', 'Read-only — connect with write access to sync')
    fireEvent.click(googleToggle)
    expect(mockState.updateTask).not.toHaveBeenCalled()

    await waitFor(() => expect(screen.getByText('App task')).toBeInTheDocument())
    fireEvent.click(screen.getByRole('button', { name: /toggle app task/i }))
    await waitFor(() => expect(mockState.updateTask).toHaveBeenCalledWith('student-1', 'app-1', { status: 'done' }))
  })
})
