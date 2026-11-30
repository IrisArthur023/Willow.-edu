# GROVE

GROVE is a student study and career readiness companion. Its interface uses a quiet forest, mint, ivory, and stone palette with a responsive planner home inspired by the supplied editorial atlas and reading app references.

## Setup

1. Install Node.js and run `npm install`.
2. Copy `.env.example` to `.env.local` and set the public frontend configuration.
3. Start the Vite app with `npm run dev`; create a production bundle with `npm run build`.

The frontend does not implement or modify the backend. `src/services/api.js` is the fetch client and `src/services/contracts.js` is the endpoint inventory. Set `VITE_AUTH_API_URL` to the backend API root (for example `https://api.example.com/api`) or to a URL ending in `/api/auth`. Set `VITE_STUDY_API_URL` to the study API root used by the existing task, event, and calendar methods. Keep `VITE_FEATURE_MOCKS=false` for real backend integration. Set it to `true` to use local mock storage for features whose APIs are still proposed. Mock mode is for local preview, not multi-device persistence.

## Authentication contract

The frontend expects `POST /auth/login`, `/auth/signup`, `/auth/google`, and `/auth/guest` to return `{ "token": "…", "user": { "id": "…", "name": "…", "email": "…" } }`. It expects `GET /auth/me` to return `{ "user": { … } }` and `POST /auth/logout` to invalidate the server session. Login/signup request bodies contain `email` and `password`; Google sends Google's credential to the backend; guest sends no body. The bearer token stays in memory only. Use an HttpOnly, Secure, SameSite cookie on the backend for persistent refresh/session behavior; the browser does not persist auth tokens. The app uses Google's official Sign in with Google component and requires a public `VITE_GOOGLE_CLIENT_ID`.

## Google Calendar

Calendar authorization is initiated only by the backend `connectCalendar` endpoint, which returns the authorization URL for a full-page redirect. The browser never constructs the OAuth URL and never receives a Google access or refresh token. Before redirect, the UI explains that GROVE requests basic Google identity (name, email, profile), read-only event details, and free/busy availability. Calendar event data is used to show the schedule; free/busy is used to find available planning time. The callback should be configured on the backend and redirect back to the frontend with `?calendar=connected` or `?calendar=error`.

In Google Cloud Console, configure an OAuth 2.0 Web application client on the backend. Add the backend callback URL (not the frontend) to **Authorized redirect URIs** and configure allowed frontend origins as needed for the backend flow. Request scopes `openid`, `email`, `profile`, `https://www.googleapis.com/auth/calendar.events.readonly`, and `https://www.googleapis.com/auth/calendar.freebusy`. While the OAuth consent screen is in Testing, only listed test users can connect. Sensitive scopes require Google verification before public launch.

## Endpoint assumptions

Existing task, event, session, study-plan, notes, pod, and Google Calendar routes are enumerated in `src/services/contracts.js`. That file also lists every assumed future endpoint for portfolio, skills, applications, contacts, flashcards/reviews, quizzes, habits/check-ins, reflections, goals, encyclopedia search/entries/answers, pod focus sessions/deadlines, and seasonal photos. Shapes should be aligned with the backend before setting mock mode off for those features. Encyclopedia answers are only shown with source links; an empty result is reported as not found.

## Tests

Run `npm test` for Vitest unit and component tests, `npm run test:e2e` for Playwright, and `npx playwright install` once to install browser binaries. End-to-end tests expect the app and an API test server configured by the Playwright environment. Calendar redirect success/cancel/error should be exercised through the backend test fixture, not a browser-built Google URL.

## Security and privacy

Do not commit `.env`, `.env.local`, OAuth client secrets, or service account files. Only public values belong in `VITE_*` variables. A production deployment should set an HTTP Content Security Policy header: restrict `default-src` to `'self'`, permit only the required Google Identity and backend origins in `script-src`/`connect-src`, allow required image sources, use `object-src 'none'`, and set `base-uri 'self'` and `frame-ancestors 'none'`. Tune the exact allowlist to the deployed OAuth and API origins.

## Assumptions and open questions

- Auth route paths and `{token,user}` response are the user-approved proposal. We additionally assume `GET /auth/me` and `POST /auth/logout`; confirm whether the server uses a cookie for refresh and the exact user fields.
- Calendar endpoints retain the existing `studyApi` method contract; confirm the payload fields for connection status, last sync, and expiry.
- New feature endpoint shapes are proposals documented in one place; confirm them against the backend before turning off mocks.
- The workspace contains `.env` and `.env.local` paths ignored by `.gitignore`; their contents were not read. This checkout has no `.git` metadata, so whether those files or any credential files were committed cannot be verified here.
