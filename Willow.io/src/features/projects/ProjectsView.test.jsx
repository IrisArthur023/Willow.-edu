import { describe, expect, it, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import ProjectsView from './ProjectsView'

vi.mock('../../AuthContext', () => ({
  useAuth: () => ({ user: { uid: 'student-1', displayName: 'Ama' } }),
}))

const mockGetTasks = vi.fn().mockResolvedValue([])
const mockCreateTask = vi.fn().mockImplementation(async (_uid, payload) => ({
  id: `created_${Math.random().toString(36).slice(2, 7)}`,
  ...payload,
}))
const mockUpdateTask = vi.fn().mockResolvedValue({})

vi.mock('../../services/studyApi', () => ({
  studyApi: {
    getTasks: (...args) => mockGetTasks(...args),
    createTask: (...args) => mockCreateTask(...args),
    updateTask: (...args) => mockUpdateTask(...args),
  },
}))

vi.mock('../../services/featureApi', () => ({
  featureApi: {
    list: vi.fn().mockResolvedValue([]),
  },
}))

describe('ProjectsView', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('renders project board columns, AI proposed breakdown, and accepts selected subtasks', async () => {
    render(<ProjectsView />)

    expect(screen.getByRole('heading', { name: /Portfolio site and report/i })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Backlog' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'In progress' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Review' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Done' })).toBeInTheDocument()
    expect(screen.getByText(/At risk: only 2 study days free/i)).toBeInTheDocument()

    const acceptBtn = screen.getByRole('button', { name: /Accept 4 tasks/i })
    expect(acceptBtn).toBeInTheDocument()

    fireEvent.click(screen.getByLabelText(/List the endpoints/i))
    expect(screen.getByRole('button', { name: /Accept 3 tasks/i })).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: /Accept 3 tasks/i }))

    await waitFor(() => {
      expect(mockCreateTask).toHaveBeenCalledTimes(3)
    })
    expect(await screen.findByText(/Added 3 tasks to Backlog/i)).toBeInTheDocument()
  })

  it('switches between Board, List, and Timeline views', () => {
    render(<ProjectsView />)

    fireEvent.click(screen.getByRole('tab', { name: 'Timeline' }))
    expect(screen.getByRole('tab', { name: 'Timeline' })).toHaveAttribute('aria-selected', 'true')

    fireEvent.click(screen.getByRole('tab', { name: 'List' }))
    expect(screen.getByRole('tab', { name: 'List' })).toHaveAttribute('aria-selected', 'true')
  })
})
