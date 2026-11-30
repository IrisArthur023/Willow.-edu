/**
 * Frontend contract inventory for the existing backend and features awaiting
 * backend support. Request/response shapes are intentionally small examples;
 * confirm these against the server before switching mock mode off.
 */
export const backendContracts = {
  auth: ['POST /auth/login → {token,user}', 'POST /auth/signup → {token,user}', 'POST /auth/google → {token,user}', 'POST /auth/guest → {token,user}', 'GET /auth/me → {user}', 'POST /auth/logout'],
  existing: {
    tasks: ['GET /tasks', 'POST /tasks', 'PATCH /tasks/:id', 'DELETE /tasks/:id'],
    events: ['GET /events', 'POST /events', 'PATCH /events/:id', 'DELETE /events/:id'],
    calendar: ['GET /calendar', 'POST /calendar/connect', 'POST /calendar/sync', 'POST /calendar/disconnect'],
    notes: ['GET /notes', 'POST /notes', 'PATCH /notes/:id', 'DELETE /notes/:id'],
    sessions: ['GET /sessions', 'POST /sessions', 'DELETE /sessions/:id'],
    studyPlan: ['GET /plan', 'PUT /plan'],
    pods: ['GET /pods', 'POST /pods', 'GET /pods/:id', 'DELETE /pods/:id'],
  },
  proposed: {
    portfolio: ['GET /portfolio', 'POST /portfolio', 'PATCH /portfolio/:id', 'DELETE /portfolio/:id'],
    skills: ['GET /skills', 'POST /skills', 'PATCH /skills/:id', 'DELETE /skills/:id'],
    applications: ['GET /applications', 'POST /applications', 'PATCH /applications/:id', 'DELETE /applications/:id'],
    contacts: ['GET /contacts', 'POST /contacts', 'PATCH /contacts/:id', 'DELETE /contacts/:id'],
    flashcards: ['GET /flashcards', 'POST /flashcards', 'PATCH /flashcards/:id', 'DELETE /flashcards/:id', 'POST /flashcards/:id/review'],
    quizzes: ['GET /quizzes', 'POST /quizzes/:id/attempts'],
    habits: ['GET /habits', 'POST /habits', 'PATCH /habits/:id', 'DELETE /habits/:id', 'POST /habits/:id/check-ins'],
    reflections: ['GET /reflections', 'POST /reflections', 'PATCH /reflections/:id'],
    goals: ['GET /goals', 'POST /goals', 'PATCH /goals/:id', 'DELETE /goals/:id'],
    encyclopedia: ['GET /encyclopedia/search?q=:query', 'GET /encyclopedia/entries/:id', 'POST /encyclopedia/ask'],
    pods: ['POST /pods/:id/focus-sessions', 'POST /pods/:id/deadlines', 'DELETE /pods/:id/deadlines/:deadlineId'],
    photos: ['GET /photos?season=:season', 'POST /photos (multipart: photo, season)', 'DELETE /photos/:id'],
  },
}

export const mockMode = import.meta.env.VITE_FEATURE_MOCKS === 'true'

