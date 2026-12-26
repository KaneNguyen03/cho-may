import { createHash } from 'node:crypto'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { cookieOptions, hashToken, issuedHash, issueToken, sessionCookie } from './session'

beforeEach(() => void vi.stubEnv('IP_HASH_SECRET', 'a-secret-for-tests-only-0123456789'))
afterEach(() => void vi.unstubAllEnvs())

test('the cookie is host-only, kept from scripts, sent over HTTPS only and not on a cross-site POST, and ends with the sandbox', () => {
  const ends = new Date('2026-12-27T00:00:00Z')
  expect(sessionCookie).toBe('__Host-cm_session')
  expect(cookieOptions(ends)).toEqual({ httpOnly: true, secure: true, sameSite: 'lax', path: '/', expires: ends })
  expect(cookieOptions(ends)).not.toHaveProperty('domain')
})

test('a token holds 256 random bits, is new every time, and is stored only as its SHA-256', () => {
  const [one, other] = [issueToken(), issueToken()]
  expect(one.token).toMatch(/^[\w-]{43}\.[\w-]{43}$/)
  expect(Buffer.from(one.token.split('.')[0], 'base64url')).toHaveLength(32)
  expect(one.token).not.toBe(other.token)
  expect(one.tokenHash).toBe(createHash('sha256').update(one.token).digest('hex'))
  expect(one.tokenHash).not.toContain(one.token.split('.')[0])
  expect(hashToken(one.token)).toBe(one.tokenHash)
})

test('the server knows a token it issued without asking the database', () => {
  const { token, tokenHash } = issueToken()
  expect(issuedHash(token)).toBe(tokenHash)
})

test.each([
  ['no cookie', () => undefined],
  ['an empty cookie', () => ''],
  ['a made-up value', () => 'x'],
  ['a made-up value of the right shape', () => `${'a'.repeat(43)}.${'b'.repeat(43)}`],
  ['a real token with another id', () => issueToken().token.replace(/^./, (first) => (first === 'A' ? 'B' : 'A'))],
  ['a real token with something after it', () => `${issueToken().token}.more`],
  ['a very long value', () => 'x'.repeat(100_000)],
])('%s is not a session, and nothing is looked up', (_, cookie) => {
  expect(issuedHash(cookie())).toBeUndefined()
})

test('a token sealed under another secret, or met when no secret is set, is not a session', () => {
  const { token } = issueToken()
  vi.stubEnv('IP_HASH_SECRET', 'another-secret-for-tests-0123456789')
  expect(issuedHash(token)).toBeUndefined()
  vi.stubEnv('IP_HASH_SECRET', undefined)
  expect(issuedHash(token)).toBeUndefined()
})
