import test from 'node:test'
import assert from 'node:assert/strict'
import { createSessionToken, verifyPassword, verifySessionToken } from './auth.js'

test('session tokens are signed, expire, and reject tampering', async () => {
  const secret = 'a-long-session-signing-secret-for-tests'
  const now = Date.UTC(2026, 0, 1)
  const token = await createSessionToken(secret, now)

  assert.equal(await verifySessionToken(token, secret, now), true)
  assert.equal(await verifySessionToken(token, 'wrong-secret', now), false)
  assert.equal(await verifySessionToken(`${token}x`, secret, now), false)
  assert.equal(await verifySessionToken(token, secret, now + 8 * 24 * 60 * 60 * 1000), false)
})

test('password verification compares against the configured password', async () => {
  const secret = 'a-long-session-signing-secret-for-tests'

  assert.equal(await verifyPassword('correct horse battery staple', 'correct horse battery staple', secret), true)
  assert.equal(await verifyPassword('wrong password', 'correct horse battery staple', secret), false)
  assert.equal(await verifyPassword('same', 'same', ''), false)
})
