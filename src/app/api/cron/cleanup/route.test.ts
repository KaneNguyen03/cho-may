import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { removeExpired } from '../../../../server/data/sandbox'
import { sweep } from '../../../../server/media/upload'
import { GET } from './route'

vi.mock('next/server', () => ({ connection: () => Promise.resolve() }))
vi.mock('../../../../server/data/sandbox', () => ({ removeExpired: vi.fn(async () => ({ sandboxes: 2, counters: 3 })) }))
vi.mock('../../../../server/media/upload', () => ({ sweep: vi.fn(async () => ({ files: 4, orphans: 1 })) }))

const secret = 's'.repeat(40)

function asked(authorization?: string) {
  const headers = authorization === undefined ? undefined : { authorization }
  return GET(new Request('https://chomay.example/api/cron/cleanup', { headers }))
}

beforeEach(() => {
  vi.stubEnv('CRON_SECRET', secret)
  vi.mocked(removeExpired).mockClear()
  vi.mocked(sweep).mockClear()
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
  expect(sweep).not.toHaveBeenCalled()
})

test.each([undefined, '', 'short'])('answers 401 to everyone when CRON_SECRET is %j', async (value) => {
  vi.stubEnv('CRON_SECRET', value)
  for (const authorization of [undefined, '', 'Bearer', 'Bearer undefined', `Bearer ${value}`, `Bearer ${secret}`])
    expect((await asked(authorization)).status, String(authorization)).toBe(401)
  expect(removeExpired).not.toHaveBeenCalled()
})

test('removes what has expired, then the files of photographs whose rows are gone and the files no row holds, and says how much, for the scheduler', async () => {
  const response = await asked(`Bearer ${secret}`)
  expect(response.status).toBe(200)
  expect(await response.json()).toEqual({ sandboxes: 2, counters: 3, files: 4, orphans: 1 })
  expect(removeExpired).toHaveBeenCalledExactlyOnceWith()
  expect(sweep).toHaveBeenCalledExactlyOnceWith({ orphans: true })
  expect(vi.mocked(removeExpired).mock.invocationCallOrder[0]).toBeLessThan(vi.mocked(sweep).mock.invocationCallOrder[0])
})

test('answers 500 when the store cannot be swept, so the scheduler shows the run as failed, and says why in the log by the kind of failure alone', async () => {
  vi.mocked(sweep).mockRejectedValueOnce(new Error('the photo store could not remove files: ETIMEDOUT'))
  const log = vi.spyOn(console, 'error').mockImplementation(() => {})
  const response = await asked(`Bearer ${secret}`)
  expect([response.status, await response.text()]).toEqual([500, ''])
  expect(log).toHaveBeenCalledExactlyOnceWith('clean-up failed: the photo store could not remove files: ETIMEDOUT')
})

test('answers 500 with nothing in it when the clean-up fails, and says why in the log only', async () => {
  vi.mocked(removeExpired).mockRejectedValueOnce(new Error('the query failed', { cause: new Error('connect ECONNREFUSED') }))
  const log = vi.spyOn(console, 'error').mockImplementation(() => {})
  const response = await asked(`Bearer ${secret}`)
  expect(response.status).toBe(500)
  expect(await response.text()).toBe('')
  expect(log).toHaveBeenCalledExactlyOnceWith('clean-up failed: connect ECONNREFUSED')
})
