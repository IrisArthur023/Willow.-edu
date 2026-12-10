# GROVE

GROVE is a student study and career readiness companion. Its interface uses a quiet forest, mint, ivory, and stone palette with a responsive planner home inspired by the supplied editorial atlas and reading app references.

## Setup

1. Install Node.js and run `npm install`.
2. Copy `.env.example` to `.env.local` and set the public frontend configuration.
3. Start the Vite app with `npm run dev`; create a production bundle with `npm run build`.

The frontend does not implement or modify the backend. `src/services/api.js` is the fetch client and `src/services/contracts.js` is the endpoint inventory. When frontend and backend share an origin, leave `VITE_AUTH_API_URL` and `VITE_STUDY_API_URL` unset to use `/api` and `/api/study`; the Vercel rewrite sends `/api/*` to the Express service. For separate hosts, set `VITE_AUTH_API_URL` to the backend API root (for example `https://api.example.com/api`) or to a URL ending in `/api/auth`, and set `VITE_STUDY_API_URL` to the study API root used by the existing task, event, and calendar methods. Keep `VITE_FEATURE_MOCKS=false` for real backend integration. Set it to `true` to use local mock storage for features whose APIs are still proposed. Mock mode is for local preview, not multi-device persistence.

Vercel deploys the `server` Express service and the `willowio` Vite frontend from their respective repository roots. Requests under `/api/*` go to the server; all other paths go to the frontend. The optional `/ed-api` development proxy is not included in this deployment.

## Authentication contract

The frontend expects `POST /auth/login`, `/auth/signup`, `/auth/google`, and `/auth/guest` to return `{ "token": "…", "user": { "id": "…", "name": "…", "email": "…" } }`. It expects `GET /auth/me` to return `{ "user": { … } }` and `POST /auth/logout` to invalidate the server session. Login/signup request bodies contain `email` and `password`; Google sends Google's credential to the backend; guest sends no body. The bearer token stays in memory only. Use an HttpOnly, Secure, SameSite cookie on the backend for persistent refresh/session behavior; the browser does not persist auth tokens. The app uses Google's official Sign in with Google component and requires a public `VITE_GOOGLE_CLIENT_ID`.

## Google Calendar

Calendar authorization is initiated only by the backend `connectCalendar` endpoint, which returns the authorization URL for a full-page redirect. The browser never constructs the OAuth URL and never receives a Google access or refresh token. Before redirect, the UI explains that GROVE requests basic Google identity (name, email, profile), read-only event details, and free/busy availability. Calendar event data is used to show the schedule; free/busy is used to find available planning time. The callback should be configured on the backend and redirect back to the frontend with `?calendar=connected` or `?calendar=error`.

In Google Cloud Console, configure the OAuth client ID used by both `VITE_GOOGLE_CLIENT_ID` and backend `GOOGLE_CLIENT_ID` as an **OAuth client ID → Web application**. For the current Vite development server, add `http://localhost:5174` under **Authorized JavaScript origins** (origins contain only scheme, host, and port; no path or trailing slash). If you open the app as `http://127.0.0.1:5174`, add that origin too. For production, add the app's exact HTTPS origin. The `origin_mismatch` error means the browser's current origin is absent from this list or the page is using a different OAuth client ID.

Add `http://localhost:5000/api/study/calendar/callback` and `http://localhost:5000/api/auth/google/callback` under **Authorized redirect URIs** for local development. Production callbacks must use the exact HTTPS backend URLs configured by `GOOGLE_REDIRECT_URI` and `GOOGLE_SIGNIN_REDIRECT_URI`. These callback URLs are separate from JavaScript origins. The app requests `openid`, `email`, `profile`, and the narrow read-only scope `https://www.googleapis.com/auth/calendar.events.readonly`; do not add broader scopes unless the product needs them. Set the consent-screen audience, app name, support and developer contact details, privacy policy, and authorized domains in Google Auth Platform. While the audience is in Testing, only listed test users can connect. Google may require verification for sensitive scopes before public use.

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
