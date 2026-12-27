import { afterEach, beforeEach, expect, test, vi } from 'vitest'

vi.mock('sharp', () => {
  throw new Error('sharp cannot be loaded here')
})
vi.mock('@vercel/blob', () => {
  throw new Error('the Blob SDK cannot be loaded here')
})
vi.mock('next/server', () => ({ connection: () => Promise.resolve() }))
vi.mock('next/cache', () => ({ refresh: () => undefined, io: () => Promise.resolve() }))
vi.mock('../auth/actor', () => ({
  getActor: async () => ({ sandboxId: 'a', userId: 'b', role: 'seller', shopId: 'c' }),
  getVisitor: async () => undefined,
  sessionHash: async () => undefined,
  clientAddress: async () => '203.0.113.1',
  keepSession: async () => undefined,
  dropSession: async () => undefined,
  orResting: async (work: () => Promise<unknown>) => work(),
}))
vi.mock('../data/sandbox', async (original) => ({ ...(await original<typeof import('../data/sandbox')>()), removeExpired: async () => ({ sandboxes: 0, counters: 0 }) }))
vi.mock('../data/users', () => ({ startOver: vi.fn(async () => 1), enterAs: async () => ({}), signOut: async () => ({}) }))
vi.mock('../data/uploads', () => ({ attemptUpload: async () => ({}), claimUpload: vi.fn(), settleUpload: vi.fn(), readUpload: vi.fn(), removeQueuedFiles: vi.fn(), unheldFiles: vi.fn() }))

const secret = 'a-secret-of-the-scheduler-0123456789'
const onePixel = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64')
const posted = () => new Request('https://chomay.example/api/upload', { method: 'POST', headers: { origin: 'https://chomay.example', host: 'chomay.example' }, body: onePixel })

beforeEach(() => {
  vi.stubEnv('CRON_SECRET', secret)
  for (const name of ['UPLOAD_DIR', 'BLOB_STORE_ID', 'UPLOADS']) vi.stubEnv(name, undefined)
})
afterEach(() => void vi.unstubAllEnvs())

test('with uploads off and neither sharp nor the Blob SDK able to load, the daily clean-up still runs and says so', async () => {
  const { GET } = await import('../../app/api/cron/cleanup/route')
  const response = await GET(new Request('https://chomay.example/api/cron/cleanup', { headers: { authorization: `Bearer ${secret}` } }))
  expect([response.status, await response.json()]).toEqual([200, { sandboxes: 0, counters: 0, files: 0, orphans: 0 }])
})

test('with uploads off and neither able to load, every press of the demo bar is answered, "Làm lại từ đầu" among them', async () => {
  const { demo } = await import('../../features/demo/actions')
  const form = new FormData()
  form.set('do', 'start-over')
  expect(await demo({}, form)).toEqual({ refused: undefined })
  const { startOver } = await import('../data/users')
  expect(startOver).toHaveBeenCalledTimes(1)
})

test('with uploads off and neither able to load, the upload address and the address of a photograph are "not found", and the product form\'s modules load', async () => {
  const [upload, media] = [await import('../../app/api/upload/route'), await import('../../app/api/media/[id]/route')]
  expect((await upload.POST(posted())).status).toBe(404)
  const id = '00000000-0000-4000-8000-000000000000'
  expect((await media.GET(new Request(`https://chomay.example/api/media/${id}`), { params: Promise.resolve({ id }) })).status).toBe(404)
  expect(Object.keys(await import('./store')).toSorted()).toEqual(['accepting', 'deadlines', 'theStore'])
  expect(typeof (await import('../../features/seller/Editor')).ProductEditor).toBe('function')
})

test('with uploads on, a sharp that cannot load fails the upload alone, in words, and says why in the log', async () => {
  vi.stubEnv('UPLOAD_DIR', 'node_modules/.cache/never-written')
  const log = vi.spyOn(console, 'error').mockImplementation(() => {})
  const { POST } = await import('../../app/api/upload/route')
  const response = await POST(posted())
  expect([response.status, await response.json()]).toEqual([503, { refused: 'unavailable' }])
  expect(log.mock.calls.flat().join(' ')).toContain('sharp cannot be loaded here')
  log.mockRestore()
  const { claimUpload } = await import('../data/uploads')
  expect(claimUpload, 'no place and no count of the day is taken for it').not.toHaveBeenCalled()
})
