import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { removeExpired } from '../../../../server/data/sandbox'
import { GET } from './route'

vi.mock('next/server', () => ({ connection: () => Promise.resolve() }))
vi.mock('../../../../server/data/sandbox', () => ({ removeExpired: vi.fn(async () => ({ sandboxes: 2, counters: 3 })) }))

const secret = 's'.repeat(40)

function asked(authorization?: string) {
  const headers = authorization === undefined ? undefined : { authorization }
  return GET(new Request('https://chomay.example/api/cron/cleanup', { headers }))
}

beforeEach(() => {
  vi.stubEnv('CRON_SECRET', secret)
  vi.mocked(removeExpired).mockClear()
})

afterEach(() => {
  vi.unstubAllEnvs()
  vi.restoreAllMocks()
})

test.each([
  ['no header', undefined],
  ['an empty header', ''],
  ['the scheme alone', 'Bearer '],
  ['another secret of the same length', `Bearer ${'t'.repeat(40)}`],
  ['the secret without the scheme', secret],
  ['the secret under another scheme', `Basic ${secret}`],
  ['the secret less its last letter', `Bearer ${secret.slice(0, -1)}`],
  ['the secret and one letter more', `Bearer ${secret}s`],
  ['the secret in capitals', `Bearer ${secret.toUpperCase()}`],
  ['the scheme in small letters', `bearer ${secret}`],
])('answers 401 with nothing in it, and removes nothing, for %s', async (_, authorization) => {
  const response = await asked(authorization)
  expect(response.status).toBe(401)
  expect(await response.text()).toBe('')
  expect([...response.headers.keys()]).toEqual([])
  expect(removeExpired).not.toHaveBeenCalled()
})

test.each([undefined, '', 'short'])('answers 401 to everyone when CRON_SECRET is %j', async (value) => {
  vi.stubEnv('CRON_SECRET', value)
  for (const authorization of [undefined, '', 'Bearer', 'Bearer undefined', `Bearer ${value}`, `Bearer ${secret}`])
    expect((await asked(authorization)).status, String(authorization)).toBe(401)
  expect(removeExpired).not.toHaveBeenCalled()
})

test('removes what has expired and says how much, for the scheduler', async () => {
  const response = await asked(`Bearer ${secret}`)
  expect(response.status).toBe(200)
  expect(await response.json()).toEqual({ sandboxes: 2, counters: 3 })
  expect(removeExpired).toHaveBeenCalledExactlyOnceWith()
})

test('answers 500 with nothing in it when the clean-up fails, and says why in the log only', async () => {
  vi.mocked(removeExpired).mockRejectedValueOnce(new Error('the query failed', { cause: new Error('connect ECONNREFUSED') }))
  const log = vi.spyOn(console, 'error').mockImplementation(() => {})
  const response = await asked(`Bearer ${secret}`)
  expect(response.status).toBe(500)
  expect(await response.text()).toBe('')
  expect(log).toHaveBeenCalledExactlyOnceWith('clean-up failed: connect ECONNREFUSED')
})
