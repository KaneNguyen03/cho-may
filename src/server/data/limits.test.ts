import { sql } from 'drizzle-orm'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test, vi } from 'vitest'
import { writeTemplate } from '../../../seed/run.mjs'
import { templateId } from '../../../seed/template.mjs'
import { migratedDatabase, noDatabase } from '../db/testing'
import { addressKey, adminActionsPerSandbox, cartLines, categoriesPerSandbox, checkoutsPerSandbox, reviewsPerSandbox, limits, longestWindowSeconds, mostInStock, photosPerProduct, productsPerShop, sandboxesAlive, sandboxesAlivePerAddress, sandboxHours, secretKey, shopsPerSandbox, uploadsPerSandbox, vouchersPerSandbox, withinLimit } from './limits'
import { searchWithinLimit } from './search'

const secret = 'a-secret-for-tests-only-0123456789'

beforeEach(() => void vi.stubEnv('IP_HASH_SECRET', secret))
afterEach(() => {
  vi.unstubAllEnvs()
  vi.useRealTimers()
})

test('the limits are the ones of design §7.3, one for all password work together (decision B24), one for changes to a cart (decision B25), one for cancels (decision B67) one for what a seller changes (decision B82) two for fetching stored photographs (decision B92) one for the tries of a sandbox at an upload (decision B98) one for what an admin changes (decision B114) and one for the role taps and sign-outs of a sandbox (decision B143), and a sandbox places 12 checkouts in its life and holds 8 shops (decision B139) of 20 products with 4 photographs each (decision B82)', () => {
  expect(limits).toEqual({
    sandboxPerAddress: { max: 5, seconds: 3_600 },
    sandboxOverall: { max: 120, seconds: 3_600 },
    signIn: { max: 10, seconds: 900 },
    register: { max: 5, seconds: 3_600 },
    session: { max: 30, seconds: 60 },
    passwordWork: { max: 30, seconds: 3_600 },
    search: { max: 60, seconds: 60 },
    cart: { max: 120, seconds: 60 },
    checkout: { max: 20, seconds: 3_600 },
    cancel: { max: 60, seconds: 3_600 },
    seller: { max: 30, seconds: 60 },
    review: { max: 20, seconds: 3_600 },
    admin: { max: 30, seconds: 60 },
    uploadOverall: { max: 50, seconds: 86_400 },
    uploadAttempt: { max: 30, seconds: 3_600 },
    media: { max: 60, seconds: 3_600 },
    mediaOverall: { max: 300, seconds: 86_400 },
  })
  expect({ sandboxesAlive, sandboxesAlivePerAddress, sandboxHours, checkoutsPerSandbox, cartLines, reviewsPerSandbox, adminActionsPerSandbox, uploadsPerSandbox, shopsPerSandbox, categoriesPerSandbox, vouchersPerSandbox, productsPerShop, photosPerProduct, mostInStock, longestWindowSeconds }).toEqual({
    sandboxesAlive: 400,
    sandboxesAlivePerAddress: 5,
    sandboxHours: 24,
    checkoutsPerSandbox: 12,
    cartLines: 8,
    reviewsPerSandbox: 30,
    adminActionsPerSandbox: 60,
    uploadsPerSandbox: 6,
    shopsPerSandbox: 8,
    categoriesPerSandbox: 20,
    vouchersPerSandbox: 20,
    productsPerShop: 20,
    photosPerProduct: 4,
    mostInStock: 9_999,
    longestWindowSeconds: 86_400,
  })
})

test('an address is kept only as a keyed hash, the same for the same address and secret', () => {
  const key = addressKey('203.0.113.7')
  expect(key).toMatch(/^[0-9a-f]{64}$/)
  expect(key).toBe(addressKey('203.0.113.7'))
  expect(key).not.toBe(addressKey('203.0.113.8'))
  vi.stubEnv('IP_HASH_SECRET', `${secret}-another`)
  expect(addressKey('203.0.113.7')).not.toBe(key)
})

test.each([
  ['an IPv4 address written inside an IPv6 one', '::ffff:203.0.113.7', '203.0.113.7'],
  ['two addresses of one IPv6 /64', '2001:db8:1:2:aaaa:bbbb:cccc:dddd', '2001:0db8:0001:0002::1'],
  ['two /64 networks of one IPv6 /48, which one home line or one tunnel is given whole', '2001:db8:1:2::1', '2001:db8:1:ffff::1'],
  ['a shortened IPv6 address and its long form', '2001:db8::1', '2001:db8:0:0:0:0:0:1'],
  ['an IPv6 address with a zone', 'fe80::1%eth0', 'fe80::2'],
  ['two values that are not addresses', "' or 1=1 --", 'x'.repeat(100_000)],
])('%s share one key', (_, one, other) => {
  expect(addressKey(one)).toBe(addressKey(other))
})

test.each([
  ['two IPv6 /48 networks', '2001:db8:1::1', '2001:db8:2::1'],
  ['zeros in the middle and zeros at the end', '1::2:3:4:5:6:7', '1::'],
  ['an address and a value that is not one', '203.0.113.7', '203.0.113.7, 198.51.100.1'],
])('%s have different keys', (_, one, other) => {
  expect(addressKey(one)).not.toBe(addressKey(other))
})

test('an email is kept in a counter only as a keyed hash, apart from the hash of an address that reads the same', () => {
  expect(secretKey('email:a@chomay.example')).toMatch(/^[0-9a-f]{64}$/)
  expect(secretKey('email:a@chomay.example')).not.toBe(secretKey('email:b@chomay.example'))
  expect(secretKey('203.0.113.7')).toBe(addressKey('203.0.113.7'))
})

test.each([undefined, '', 'short'])('no key is made when IP_HASH_SECRET is %j', (value) => {
  vi.stubEnv('IP_HASH_SECRET', value)
  expect(() => addressKey('203.0.113.7')).toThrow('IP_HASH_SECRET is not set')
})

describe.skipIf(noDatabase)('the counters, in a database', { timeout: 60_000 }, () => {
  let database: Awaited<ReturnType<typeof migratedDatabase>>
  const midnight = Date.parse('2026-12-26T00:00:00Z')
  const counters = async () => (await database.db.execute(sql`select key, count from rate_limits order by key, window_start`)).rows

  beforeAll(async () => {
    database = await migratedDatabase()
    await writeTemplate(database.url)
  }, 60_000)

  afterAll(async () => {
    await database?.close()
  })

  beforeEach(() => database.db.execute(sql`delete from rate_limits`))

  test.each(Object.entries(limits))('%s allows its number in one window, refuses the next, and starts again in the next window', async (name, { max, seconds }) => {
    const action = name as keyof typeof limits
    const at = (secondsIn: number) => new Date(midnight + secondsIn * 1_000)
    for (let call = 1; call <= max; call++) expect(await withinLimit(database.db, action, 'one', at(0)), `call ${call}`).toBe(true)
    expect(await withinLimit(database.db, action, 'one', at(0))).toBe(false)
    expect(await withinLimit(database.db, action, 'one', at(seconds - 1))).toBe(false)
    expect(await withinLimit(database.db, action, 'other', at(seconds - 1))).toBe(true)
    expect(await withinLimit(database.db, action, 'one', at(seconds))).toBe(true)
    expect(await counters()).toEqual([
      { key: `${action}:one`, count: 1 },
      { key: `${action}:other`, count: 1 },
    ])
  })

  test('a window is taken from the clock of the database, not from the clock of the function', async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: Date.parse('2031-01-01T00:00:00Z') })
    expect(await withinLimit(database.db, 'signIn', 'one')).toBe(true)
    const stored = await database.db.execute(sql`select window_start <= now() and window_start > now() - interval '15 minutes' as current from rate_limits`)
    expect(stored.rows).toEqual([{ current: true }])
  })

  test('calls at the same moment are all counted', async () => {
    const answers = await Promise.all(Array.from({ length: 30 }, () => withinLimit(database.db, 'signIn', 'one', new Date(midnight))))
    expect(answers.filter(Boolean)).toHaveLength(limits.signIn.max)
    expect(await counters()).toEqual([{ key: 'signIn:one', count: 30 }])
  })

  test('a search in a sandbox is refused after sixty in a minute from one address, and the address is not stored', async () => {
    await database.db.execute(sql`select pg_sleep(case when extract(second from now()) > 40 then 60.25 - extract(second from now()) else 0 end)`)
    const first = Array.from({ length: limits.search.max }, () => searchWithinLimit(database.db, templateId, 'non la', '203.0.113.7'))
    expect(new Set((await Promise.all(first)).map((slugs) => slugs?.join()))).toEqual(new Set(['non-la-co-dan-tay']))
    expect(await searchWithinLimit(database.db, templateId, 'non la', '203.0.113.7')).toBeNull()
    expect(await searchWithinLimit(database.db, templateId, 'non la', '203.0.113.8')).toEqual(['non-la-co-dan-tay'])
    const stored = JSON.stringify(await counters())
    expect(stored).toContain(`search:${addressKey('203.0.113.7')}`)
    expect(stored).not.toContain('203.0.113')
  })
})
