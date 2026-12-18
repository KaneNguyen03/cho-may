import { once } from 'node:events'
import { type AddressInfo, createServer } from 'node:net'
import { afterEach, expect, test, vi } from 'vitest'
import { noDatabase } from '../../../server/db/testing'

vi.mock('next/server', () => ({ connection: () => Promise.resolve() }))

async function ready() {
  const { GET } = await import('./route')
  const { getDb } = await import('../../../server/db/client')
  try {
    return await GET()
  } finally {
    await getDb().$client.end()
  }
}

afterEach(() => {
  vi.unstubAllEnvs()
  vi.restoreAllMocks()
  vi.resetModules()
})

test('answers 503, and says why in the log, when the database cannot be reached', async () => {
  vi.stubEnv('DATABASE_URL', 'postgres://127.0.0.1:9/nowhere')
  const log = vi.spyOn(console, 'error').mockImplementation(() => {})
  const response = await ready()
  expect(response.status).toBe(503)
  expect(await response.text()).toBe('not ready')
  expect(log).toHaveBeenCalledWith(expect.stringMatching(/^not ready: connect ECONNREFUSED/))
})

test('answers 503 within seconds when the server takes the connection and never speaks', { timeout: 15_000 }, async () => {
  const silent = createServer(() => {}).listen(0, '127.0.0.1')
  await once(silent, 'listening')
  vi.stubEnv('DATABASE_URL', `postgres://127.0.0.1:${(silent.address() as AddressInfo).port}/nowhere`)
  const log = vi.spyOn(console, 'error').mockImplementation(() => {})
  const started = Date.now()
  try {
    expect((await ready()).status).toBe(503)
  } finally {
    silent.close()
  }
  expect(Date.now() - started).toBeLessThan(8_000)
  expect(log).toHaveBeenCalledWith(expect.stringMatching(/^not ready: .*timeout/))
})

test.skipIf(noDatabase)('answers 200 when the database answers', async () => {
  const response = await ready()
  expect(response.status).toBe(200)
  expect(await response.text()).toBe('ready')
})
