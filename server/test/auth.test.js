import { test, describe } from 'node:test'
import assert from 'node:assert/strict'
import { generateToken, requireAuth } from '../src/auth.js'

function responseRecorder() {
  return {
    statusCode: 200,
    body: null,
    status(code) { this.statusCode = code; return this },
    json(body) { this.body = body; return this },
  }
}

describe('JWT authentication boundary', () => {
  test('rejects user identity supplied only by headers, body, or query', () => {
    const req = {
      headers: { 'x-user-id': 'victim', 'x-firebase-uid': 'victim' },
      body: { userId: 'victim' },
      query: { userId: 'victim' },
    }
    const res = responseRecorder()
    let nextCalled = false

    requireAuth(req, res, () => { nextCalled = true })

    assert.equal(nextCalled, false)
    assert.equal(res.statusCode, 401)
    assert.equal(req.user, undefined)
  })

  test('accepts an identity from a valid bearer JWT', () => {
    const previousSecret = process.env.JWT_SECRET
    process.env.JWT_SECRET = 'test-only-random-secret-that-is-long-enough'
    try {
      const token = generateToken({ id: 'signed-user' })
      const req = { headers: { authorization: `Bearer ${token}` }, body: {}, query: {} }
      const res = responseRecorder()
      let nextCalled = false

      requireAuth(req, res, () => { nextCalled = true })

      assert.equal(nextCalled, true)
      assert.equal(req.user.id, 'signed-user')
    } finally {
      if (previousSecret === undefined) delete process.env.JWT_SECRET
      else process.env.JWT_SECRET = previousSecret
    }
  })
})
