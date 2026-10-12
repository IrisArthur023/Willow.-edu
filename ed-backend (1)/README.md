# Ed - Study Buddy backend (FastAPI)

## Run

On Windows, double-click `run.bat` to launch both the API and user interface.

Start the API from this folder:

```powershell
.\venv\Scripts\Activate.ps1
pip install -r requirements.txt
uvicorn app.main:app --reload
```

Then, in a second terminal, start the user interface:

```powershell
cd frontend
pnpm install
pnpm dev
```

Open the UI at the URL Vite prints (normally `http://localhost:5173`). It proxies `/api/*` to
FastAPI at `http://127.0.0.1:8000`, so both apps run together without extra CORS setup.

API docs: `http://127.0.0.1:8000/docs`.

## Configuration (.env)
Copy `.env.example` to `.env` and fill it in. Real keys live only in `.env` (git-ignored) or in your host's
environment-variable settings. The server logs whether each setting is set, never its value.

| Variable | Purpose |
| --- | --- |
| `ANTHROPIC_API_KEY`, `ED_MODEL` | Claude, for notes and flashcards |
| `CHROMA_API_KEY`, `CHROMA_TENANT`, `CHROMA_DATABASE` | Chroma Cloud. Leave the key empty to use a local folder (`CHROMA_PATH`) |
| `EXTENSION_ID` | Only this browser extension may call the API (find it in `chrome://extensions`) |
| `FREE_DAILY_RESEARCH_LIMIT` | Researches per install per day |

The first research run with Chroma downloads a small embedding model, so it is slower once.

## Research (for the Wits extension)
`POST /research` with header `X-Install-Id: <uuid>` and body `{"topic": "..."}`. It searches DuckDuckGo, reads the
pages, keeps the most relevant passages with Chroma, and has Claude write a summary and notes. It returns
`{summary, notes, sources, webSearch, remaining}`. In the extension's `sidepanel.js`, set `API_URL` to
`https://<your-server>/research`.

## Flow
1. POST /decks                       create a deck
2. POST /decks/{id}/generate         {"text": "...notes..."}  -> draft cards
   POST /decks/{id}/generate-pdf     multipart file upload (text PDFs only)
3. PATCH/DELETE /cards/{id}          edit or remove drafts
4. POST /decks/{id}/approve          approve remaining drafts
5. GET  /decks/{id}/due              cards due now
6. POST /cards/{id}/review           {"rating": 1-4}  (Again/Hard/Good/Easy) -> FSRS reschedules
7. GET  /decks/{id}/stats            cards, due, graduated, streak
8. GET  /decks/{id}/weak-areas       topics ranked by "Again" rate
9. POST /decks/{id}/practice         {"topic": "..."} -> new practice cards on a weak topic

## Not built yet
Auth / multiple users, quiz-style questions (Phase 2), teacher side, OCR for image/scanned notes.
