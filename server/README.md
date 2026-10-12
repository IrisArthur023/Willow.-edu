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
JWT_SECRET=your_custom_secret_key
JWT_EXPIRES_IN=7d
```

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
