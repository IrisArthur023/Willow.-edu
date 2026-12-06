# Willow Manual Auth Micro Backend

A lightweight, standalone JavaScript microservice for manual email/password authentication using Express, bcryptjs, and JSON Web Tokens (JWT).

---

## Features

- **Standard Token Auth**: JSON Web Tokens (JWT) signed with configurable expiration.
- **Password Security**: Strong salt & hash using `bcryptjs`.
- **Zero Heavy Setup**: Persistent file-backed JSON store with atomic file swapping (`data/users.json`).
- **CORS Enabled**: Ready to accept requests from your Vite / React client (`http://localhost:5174`, etc.).
- **Hot Reloading / Watch**: Built-in `npm run dev` with Node's native `--watch` flag.

---

## Getting Started

### 1. Install & Run

```bash
cd server
npm install
npm run dev
```

The server will start at:
- `http://localhost:5000`
- Health check: `http://localhost:5000/api/health`

### 2. Environment Variables (`.env`)

```env
PORT=5000
# Generate with: node -e "console.log(require('node:crypto').randomBytes(48).toString('base64url'))"
JWT_SECRET=replace_with_a_random_64_character_secret
JWT_EXPIRES_IN=7d
GOOGLE_TOKEN_ENCRYPTION_KEY=replace_with_a_random_32_byte_base64url_key
TELEGRAM_BOT_TOKEN=your_rotated_bot_token
TELEGRAM_WEBHOOK_SECRET=your_random_secret_at_least_32_chars
```

`JWT_SECRET` must be set to a random value at least 32 characters long or the server will refuse to start. Generate a separate 32-byte base64url `GOOGLE_TOKEN_ENCRYPTION_KEY`; Google Calendar tokens are encrypted with AES-256-GCM before they are written to the JSON store. Keep both values in the deployment's secret manager and back up the encryption key securely; losing it makes stored Calendar connections unreadable.

Email account passwords must be at least 12 characters and no more than 72 UTF-8 bytes (the bcrypt input limit).

### Notion Custom Agent

Set `NOTION_API_TOKEN` and `NOTION_AGENT_ID` in the server environment to enable the authenticated Notion chat page. Create an internal Notion integration with Custom Agent access, give it access to the intended agent and any pages the agent needs, then copy its secret and the agent ID into the server's secret manager. These values are server-only; do not add them to frontend `VITE_` variables. The server associates active chat threads with the signed-in user in memory, so a server restart clears active conversation access.

### Telegram notifications

Telegram credentials are server-only. Set `TELEGRAM_BOT_TOKEN` and a random `TELEGRAM_WEBHOOK_SECRET` in the backend environment, then configure the bot webhook to `https://<your-api-host>/api/telegram/webhook` with Telegram's `secret_token` set to the same webhook secret. Use HTTPS in production.

After deployment, a signed-in user can open **Settings → Telegram alerts**, generate a pairing code, and send `/start <code>` to the bot. The code expires after 10 minutes. The authenticated API also exposes `GET /api/telegram/status`, `POST /api/telegram/pairing`, `POST /api/telegram/test`, and `POST /api/telegram/notify` (`{ "text": "..." }`).

Do not put the bot token in frontend variables or commit it. Rotate any token that has been pasted into chat, logs, or source control before configuring the server.

---

## API Endpoints

### 1. Register User
- **Method**: `POST`
- **URL**: `/api/auth/register`
- **Headers**: `Content-Type: application/json`
- **Body**:
  ```json
  {
    "email": "user@example.com",
    "password": "securepassword123",
    "name": "Alex"
  }
  ```
- **Response (201 Created)**:
  ```json
  {
    "success": true,
    "token": "eyJhbGciOiJIUzI1NiIs...",
    "user": {
      "id": "usr_1728312000000_abc123",
      "email": "user@example.com",
      "name": "Alex",
      "createdAt": "2026-10-07T14:53:34.000Z"
    }
  }
  ```

---

### 2. Login User
- **Method**: `POST`
- **URL**: `/api/auth/login`
- **Headers**: `Content-Type: application/json`
- **Body**:
  ```json
  {
    "email": "user@example.com",
    "password": "securepassword123"
  }
  ```
- **Response (200 OK)**:
  ```json
  {
    "success": true,
    "token": "eyJhbGciOiJIUzI1NiIs...",
    "user": {
      "id": "usr_1728312000000_abc123",
      "email": "user@example.com",
      "name": "Alex"
    }
  }
  ```

---

### 3. Get Current User (`/me`)
- **Method**: `GET`
- **URL**: `/api/auth/me`
- **Headers**:
  ```
  Authorization: Bearer <your_jwt_token>
  ```
- **Response (200 OK)**:
  ```json
  {
    "success": true,
    "user": {
      "id": "usr_1728312000000_abc123",
      "email": "user@example.com",
      "name": "Alex",
      "createdAt": "2026-10-07T14:53:34.000Z"
    }
  }
  ```

---

### 4. Logout
- **Method**: `POST`
- **URL**: `/api/auth/logout`
- **Response (200 OK)**:
  ```json
  {
    "success": true,
    "message": "Logged out successfully."
  }
  ```

---

## Frontend Integration

A ready-to-use client service is already included at:
[`Willow.io/src/services/manualAuth.js`](../Willow.io/src/services/manualAuth.js)

Example usage in React:
```javascript
import { manualAuth } from './services/manualAuth'

// Register
const res = await manualAuth.register('alex@example.com', 'password123', 'Alex')

// Login
const res = await manualAuth.login('alex@example.com', 'password123')

// Check logged in user on app startup
const user = await manualAuth.getMe()

// Logout
await manualAuth.logout()
```
