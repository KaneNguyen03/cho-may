import { afterEach, expect, test, vi } from 'vitest'
import { noDatabase } from '../../../server/db/testing'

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

test.skipIf(noDatabase)('answers 200 when the database answers', async () => {
  const response = await ready()
  expect(response.status).toBe(200)
  expect(await response.text()).toBe('ready')
})
