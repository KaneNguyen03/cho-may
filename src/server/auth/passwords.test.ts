import { expect, test } from 'vitest'
import { hashPassword, passwordWork, verifyPassword } from './passwords'

const typed = 'mật khẩu dài 12'

test('the work is one of the settings OWASP lists for scrypt: N=2^16, r=8, p=2', () => {
  expect(passwordWork).toEqual({ N: 65_536, r: 8, p: 2 })
})

test('what is stored is the work, a salt and a key, and never the password', { timeout: 120_000 }, async () => {
  const stored = await hashPassword(typed)
  expect(stored).toMatch(/^scrypt\$N=65536,r=8,p=2\$[A-Za-z0-9_-]{22}\$[A-Za-z0-9_-]{43}$/)
  expect(stored).not.toContain(typed)
  expect(await hashPassword(typed)).not.toBe(stored)
})

test('the right password is accepted and any other is refused', { timeout: 120_000 }, async () => {
  const stored = await hashPassword(typed)
  expect(await verifyPassword(typed, stored)).toBe(true)
  expect(await verifyPassword(`${typed} `, stored)).toBe(false)
  expect(await verifyPassword('', stored)).toBe(false)
  expect(await verifyPassword(stored, stored)).toBe(false)
})

test('a password is checked with the work its own hash names, so the work can be raised later', { timeout: 120_000 }, async () => {
  const lighter = await hashPassword(typed, { N: 1_024, r: 8, p: 1 })
  expect(lighter).toMatch(/^scrypt\$N=1024,r=8,p=1\$/)
  expect(await verifyPassword(typed, lighter)).toBe(true)
  expect(await verifyPassword('khác', lighter)).toBe(false)
})

test.each([null, undefined, '', 'plain', 'scrypt$N=65536,r=8,p=2$salt', `scrypt$N=${2 ** 30},r=8,p=2$c2FsdA$a2V5`])(
  'an account without a usable hash (%j) is refused after the same work as a wrong password',
  { timeout: 120_000 },
  async (stored) => {
    const real = await hashPassword(typed)
    const timed = async (against: string | null | undefined) => {
      const started = process.cpuUsage()
      expect(await verifyPassword(typed, against)).toBe(false)
      const spent = process.cpuUsage(started)
      return spent.user + spent.system
    }
    const [missing, wrong] = [await timed(stored), await timed(real.replace(/[^$](?=[^$]*$)/, (first) => (first === 'A' ? 'B' : 'A')))]
    expect(missing).toBeGreaterThan(wrong / 4)
  },
)
