import test from 'node:test'
import assert from 'node:assert/strict'
import { createSessionToken, verifySessionToken } from './auth.js'

test('session tokens preserve browser identity, expire, and reject tampering', async () => {
  const secret = 'a-long-session-signing-secret-for-tests'
  const now = Date.UTC(2026, 0, 1)
  const token = await createSessionToken(secret, 'browser-one', now)
  const otherToken = await createSessionToken(secret, 'browser-two', now)

  assert.equal(await verifySessionToken(token, secret, now), 'browser-one')
  assert.equal(await verifySessionToken(otherToken, secret, now), 'browser-two')
  assert.notEqual(await verifySessionToken(token, secret, now), await verifySessionToken(otherToken, secret, now))
  assert.equal(await verifySessionToken(token, 'wrong-secret', now), null)
  assert.equal(await verifySessionToken(`${token}x`, secret, now), null)
  assert.equal(await verifySessionToken(token, secret, now + 366 * 24 * 60 * 60 * 1000), null)
})

test('session tokens reject weak signing secrets', async () => {
  assert.equal(await verifySessionToken('not-a-token', 'short'), null)
  await assert.rejects(createSessionToken('short', 'browser-one'))
})
