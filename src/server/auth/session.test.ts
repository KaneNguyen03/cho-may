import { createHash } from 'node:crypto'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { cookieOptions, hashToken, issuedHash, issueToken, sessionCookie } from './session'

beforeEach(() => void vi.stubEnv('IP_HASH_SECRET', 'a-secret-for-tests-only-0123456789'))
afterEach(() => {
  vi.unstubAllEnvs()
  vi.useRealTimers()
})

test('the cookie is host-only, kept from scripts, sent over HTTPS only and not on a cross-site POST, and ends with the sandbox', () => {
  const ends = new Date('2026-12-27T00:00:00Z')
  expect(sessionCookie).toBe('__Host-cm_session')
  expect(cookieOptions(ends)).toEqual({ httpOnly: true, secure: true, sameSite: 'lax', path: '/', expires: ends })
  expect(cookieOptions(ends)).not.toHaveProperty('domain')
})

const tomorrow = () => new Date(Date.now() + 24 * 3_600_000)

test('a token holds 256 random bits and the second its sandbox ends, is new every time, and is stored only as its SHA-256', () => {
  const ends = tomorrow()
  const [one, other] = [issueToken(ends), issueToken(ends)]
  expect(one.token).toMatch(/^[\w-]{43}\.\d{10}\.[\w-]{43}$/)
  expect(one.token.split('.')[1]).toBe(String(Math.ceil(ends.getTime() / 1000)))
  expect(Buffer.from(one.token.split('.')[0], 'base64url')).toHaveLength(32)
  expect(one.token).not.toBe(other.token)
  expect(one.tokenHash).toBe(createHash('sha256').update(one.token).digest('hex'))
  expect(one.tokenHash).not.toContain(one.token.split('.')[0])
  expect(hashToken(one.token)).toBe(one.tokenHash)
})

test('the server knows a token it issued without asking the database', () => {
  const { token, tokenHash } = issueToken(tomorrow())
  expect(issuedHash(token)).toBe(tokenHash)
})

test('a token whose sandbox has ended is nobody\'s from that second on, and nothing is looked up', () => {
  const ends = new Date(Date.now() + 60_000)
  const { token, tokenHash } = issueToken(ends)
  expect(issuedHash(token)).toBe(tokenHash)
  vi.useFakeTimers({ toFake: ['Date'], now: ends.getTime() + 1_000 })
  expect(issuedHash(token)).toBeUndefined()
  expect(issuedHash(issueToken(new Date(0)).token)).toBeUndefined()
})

test('the end is under the seal: a token given a later end is nobody\'s', () => {
  const [id, ends, seal] = issueToken(new Date(Date.now() - 1_000)).token.split('.')
  expect(issuedHash(`${id}.${Number(ends) + 86_400}.${seal}`)).toBeUndefined()
  expect(issuedHash(`${id}.${seal}`)).toBeUndefined()
})

test.each([
  ['no cookie', () => undefined],
  ['an empty cookie', () => ''],
  ['a made-up value', () => 'x'],
  ['a made-up value of the right shape', () => `${'a'.repeat(43)}.9999999999.${'b'.repeat(43)}`],
  ['a real token with another id', () => issueToken(tomorrow()).token.replace(/^./, (first) => (first === 'A' ? 'B' : 'A'))],
  ['a real token with something after it', () => `${issueToken(tomorrow()).token}.more`],
  ['a very long value', () => 'x'.repeat(100_000)],
])('%s is not a session, and nothing is looked up', (_, cookie) => {
  expect(issuedHash(cookie())).toBeUndefined()
})

test('a token sealed under another secret, or met when no secret is set, is not a session', () => {
  const { token } = issueToken(tomorrow())
  vi.stubEnv('IP_HASH_SECRET', 'another-secret-for-tests-0123456789')
  expect(issuedHash(token)).toBeUndefined()
  vi.stubEnv('IP_HASH_SECRET', undefined)
  expect(issuedHash(token)).toBeUndefined()
})
