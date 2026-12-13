const cookieName = 'todo_session'
const sessionLifetimeSeconds = 60 * 60 * 24 * 7
const encoder = new TextEncoder()

function toBase64Url(bytes: Uint8Array): string {
  let binary = ''
  for (const byte of bytes) binary += String.fromCharCode(byte)
  return btoa(binary).replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_')
}

function fromBase64Url(value: string): Uint8Array {
  const base64 = value.replace(/-/g, '+').replace(/_/g, '/')
  const binary = atob(base64.padEnd(Math.ceil(base64.length / 4) * 4, '='))
  return Uint8Array.from(binary, (character) => character.charCodeAt(0))
}

async function signingKey(secret: string): Promise<CryptoKey> {
  return crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign', 'verify'],
  )
}

export function constantTimeEqual(left: Uint8Array, right: Uint8Array): boolean {
  let difference = left.length ^ right.length
  const length = Math.max(left.length, right.length)
  for (let index = 0; index < length; index += 1) {
    difference |= (left[index] ?? 0) ^ (right[index] ?? 0)
  }
  return difference === 0
}

export async function verifyPassword(attempt: string, expected: string, secret: string): Promise<boolean> {
  if (!secret) return false
  const key = await signingKey(secret)
  const [attemptDigest, expectedDigest] = await Promise.all([
    crypto.subtle.sign('HMAC', key, encoder.encode(attempt)),
    crypto.subtle.sign('HMAC', key, encoder.encode(expected)),
  ])
  return constantTimeEqual(new Uint8Array(attemptDigest), new Uint8Array(expectedDigest))
}

export async function fingerprint(value: string, secret: string): Promise<string> {
  const key = await signingKey(secret)
  const digest = await crypto.subtle.sign('HMAC', key, encoder.encode(value))
  return toBase64Url(new Uint8Array(digest))
}

export async function createSessionToken(secret: string, now = Date.now()): Promise<string> {
  const payload = toBase64Url(encoder.encode(JSON.stringify({
    subject: 'personal',
    expiresAt: Math.floor(now / 1000) + sessionLifetimeSeconds,
  })))
  const key = await signingKey(secret)
  const signature = await crypto.subtle.sign('HMAC', key, encoder.encode(payload))
  return `${payload}.${toBase64Url(new Uint8Array(signature))}`
}

export async function verifySessionToken(token: string, secret: string, now = Date.now()): Promise<boolean> {
  if (!secret) return false
  const [payload, signature, extra] = token.split('.')
  if (!payload || !signature || extra !== undefined) return false

  try {
    const key = await signingKey(secret)
    const signatureBytes = fromBase64Url(signature)
    const signatureBuffer = new ArrayBuffer(signatureBytes.byteLength)
    new Uint8Array(signatureBuffer).set(signatureBytes)
    const valid = await crypto.subtle.verify(
      'HMAC',
      key,
      signatureBuffer,
      encoder.encode(payload),
    )
    if (!valid) return false

    const claims: unknown = JSON.parse(new TextDecoder().decode(fromBase64Url(payload)))
    if (typeof claims !== 'object' || claims === null) return false
    const session = claims as { subject?: unknown; expiresAt?: unknown }
    return session.subject === 'personal'
      && typeof session.expiresAt === 'number'
      && session.expiresAt > Math.floor(now / 1000)
  } catch {
    return false
  }
}

export function sessionTokenFromRequest(request: Request): string | null {
  const cookies = request.headers.get('Cookie')?.split(';') ?? []
  for (const cookie of cookies) {
    const separator = cookie.indexOf('=')
    if (separator < 0 || cookie.slice(0, separator).trim() !== cookieName) continue
    return cookie.slice(separator + 1).trim()
  }
  return null
}

export function sessionCookie(token: string, maxAge = sessionLifetimeSeconds): string {
  return `${cookieName}=${token}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=${maxAge}`
}
