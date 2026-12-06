import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import NotionMeetingNotesView from './NotionMeetingNotesView'

vi.mock('../../services/api', () => ({
  notionApi: {
    connection: vi.fn(async () => ({ oauthConfigured: true, connection: { connected: false } })),
    connect: vi.fn(async () => ({ authorizationUrl: 'https://api.notion.com/v1/oauth/authorize' })),
    disconnect: vi.fn(async () => ({ connected: false })),
    testConnection: vi.fn(async () => ({ connection: { connected: true } })),
    listMeetingNotes: vi.fn(async () => ({ results: [], hasMore: false })),
  },
}))
vi.mock('wouter', () => ({
  Link: ({ href, children, ...props }) => <a href={href} {...props}>{children}</a>,
}))

afterEach(cleanup)

describe('NotionMeetingNotesView', () => {
  it('renders the reconstructed Connect Notion setup layout', async () => {
    render(<NotionMeetingNotesView />)
    expect(await screen.findByRole('heading', { name: 'Connect Notion' })).toBeInTheDocument()
    expect(screen.getByText('Step 1 of 3')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Connect your workspace' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'You stay in control' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'What you will see' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /connect notion/i })).toBeInTheDocument()
  })
})
