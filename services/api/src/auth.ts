const cookieName = 'todo_session'
const sessionLifetimeSeconds = 60 * 60 * 24 * 365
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
  if (secret.length < 32) throw new Error('SESSION_SECRET must be at least 32 characters')
  return crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign', 'verify'],
  )
}

export async function createSessionToken(
  secret: string,
  subject: string,
  now = Date.now(),
): Promise<string> {
  const payload = toBase64Url(encoder.encode(JSON.stringify({
    subject,
    expiresAt: Math.floor(now / 1000) + sessionLifetimeSeconds,
  })))
  const key = await signingKey(secret)
  const signature = await crypto.subtle.sign('HMAC', key, encoder.encode(payload))
  return `${payload}.${toBase64Url(new Uint8Array(signature))}`
}

export async function verifySessionToken(
  token: string,
  secret: string,
  now = Date.now(),
): Promise<string | null> {
  if (secret.length < 32) return null
  const [payload, signature, extra] = token.split('.')
  if (!payload || !signature || extra !== undefined) return null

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
    if (!valid) return null

    const claims: unknown = JSON.parse(new TextDecoder().decode(fromBase64Url(payload)))
    if (typeof claims !== 'object' || claims === null) return null
    const session = claims as { subject?: unknown; expiresAt?: unknown }
    if (typeof session.subject !== 'string' || !session.subject
        || typeof session.expiresAt !== 'number'
        || session.expiresAt <= Math.floor(now / 1000)) return null
    return session.subject
  } catch {
    return null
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

export function sessionCookie(token: string): string {
  return `${cookieName}=${token}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=${sessionLifetimeSeconds}`
}
