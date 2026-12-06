import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import NotesView from './NotesView'

vi.mock('../AuthContext', () => ({ useAuth: () => ({ user: { id: 'student-1', displayName: 'Ari' } }) }))
vi.mock('../services/studyApi', () => ({
  studyApi: {
    getReadOnlyDocuments: vi.fn(async () => Object.freeze([
      Object.freeze({
        id: 'doc_1',
        name: 'Lecture 1 Notes',
        fileName: 'lecture-1.txt',
        fileType: 'text/plain',
        fileSize: 2048,
        textPreview: 'Key takeaways from lecture 1.',
        createdAt: '2026-12-01T10:00:00.000Z',
      }),
    ])),
  },
}))
vi.mock('wouter', () => ({
  Link: ({ href, children, ...props }) => <a href={href} {...props}>{children}</a>,
}))

afterEach(cleanup)

describe('NotesView (read-only documents window)', () => {
  it('renders user documents via getReadOnlyDocuments without edit or delete actions', async () => {
    render(<NotesView />)
    expect(document.title).toBe('Notes — Willow')
    expect(screen.getByRole('heading', { name: 'Notes' })).toBeInTheDocument()
    expect(screen.getByText('Read-only')).toBeInTheDocument()
    expect(await screen.findByText('Key takeaways from lecture 1.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /delete/i })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /upload/i })).not.toBeInTheDocument()
  })
})
