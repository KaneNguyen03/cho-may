import { randomUUID } from 'node:crypto'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { getVisitor } from '../../../../server/auth/actor'
import { readUpload } from '../../../../server/data/uploads'
import { GET } from './route'

vi.mock('next/server', () => ({ connection: () => Promise.resolve() }))
vi.mock('../../../../server/auth/actor', () => ({ getVisitor: vi.fn() }))
vi.mock('../../../../server/data/uploads', () => ({ readUpload: vi.fn() }))

const [sandboxId, id] = [randomUUID(), randomUUID()]
const pathname = `${sandboxId}/${id}.webp`
const picture = Buffer.from('RIFF\x0c\0\0\0WEBPVP8 ', 'latin1')
const visitor = { sandboxId, expiresAt: new Date(Date.now() + 3_600_000), secondsLeft: 3_600 }
let folder: string

const asked = (name: string = id, headers: Record<string, string> = {}) => GET(new Request(`https://chomay.example/api/media/${name}`, { headers }), { params: Promise.resolve({ id: name }) })
const headersOf = (response: Response) => Object.fromEntries(response.headers)

beforeEach(() => {
  folder = mkdtempSync(join(tmpdir(), 'media-route-'))
  mkdirSync(join(folder, sandboxId))
  writeFileSync(join(folder, pathname), picture)
  vi.stubEnv('UPLOAD_DIR', folder)
  vi.mocked(getVisitor).mockReset().mockResolvedValue(visitor)
  vi.mocked(readUpload).mockReset().mockResolvedValue({ pathname })
})
afterEach(() => {
  vi.unstubAllEnvs()
  vi.restoreAllMocks()
  rmSync(folder, { recursive: true, force: true })
})

test('a session of the sandbox that holds the photograph is sent its bytes, as WebP whatever a browser might guess, under this site\'s own name, kept out of shared caches, and by no redirect', async () => {
  const response = await asked()
  expect(response.status).toBe(200)
  expect(Buffer.from(await response.arrayBuffer())).toEqual(picture)
  expect(headersOf(response)).toEqual({
    'cache-control': 'private, no-cache',
    'content-disposition': 'inline; filename="photo.webp"',
    'content-length': String(picture.length),
    'content-type': 'image/webp',
    etag: `"${id}"`,
    'x-content-type-options': 'nosniff',
  })
  expect(vi.mocked(readUpload).mock.calls).toEqual([[sandboxId, { upload: id, cached: false }]])
})

test('who asks is the sandbox of the session and nothing the address names: with no session the data layer is asked as nobody, and the answer is "not found"', async () => {
  vi.mocked(getVisitor).mockResolvedValue(undefined)
  vi.mocked(readUpload).mockResolvedValue(undefined)
  const response = await asked(id, { 'x-sandbox': sandboxId, cookie: `sandbox=${sandboxId}` })
  expect([response.status, await response.text(), headersOf(response)]).toEqual([404, '', { 'cache-control': 'no-store' }])
  expect(vi.mocked(readUpload).mock.calls).toEqual([[undefined, { upload: id, cached: false }]])
})

test('a photograph of another sandbox, one that was never stored and one whose file is gone get the same "not found" as an id nobody made', async () => {
  vi.mocked(readUpload).mockResolvedValueOnce(undefined).mockResolvedValueOnce({ pathname: `${sandboxId}/${randomUUID()}.webp` })
  const answers = [await asked(), await asked(), await asked('khong-co')]
  expect(await Promise.all(answers.map(async (response) => [response.status, await response.text(), headersOf(response)]))).toEqual(Array(3).fill([404, '', { 'cache-control': 'no-store' }]))
})

test.each(['x', '..', '%2e%2e%2f', `${randomUUID()}.webp`, randomUUID().toUpperCase(), `${randomUUID()}'--`, 'a'.repeat(5_000), ''])('an id that is not one, %j, is not found before anyone is asked who they are', async (name) => {
  expect((await asked(name)).status).toBe(404)
  expect([vi.mocked(getVisitor).mock.calls.length, vi.mocked(readUpload).mock.calls.length]).toEqual([0, 0])
})

test('with no store nothing is served, and nobody is asked who they are', async () => {
  vi.stubEnv('UPLOAD_DIR', undefined)
  expect((await asked()).status).toBe(404)
  expect(getVisitor).not.toHaveBeenCalled()
})

test('with uploads off a photograph already stored is still served', async () => {
  vi.stubEnv('UPLOADS', 'off')
  expect((await asked()).status).toBe(200)
})

test('a browser that already holds the photograph is told so without the store being read, and only for the validator of this very photograph', async () => {
  rmSync(join(folder, pathname))
  const held = await asked(id, { 'if-none-match': `"${id}"` })
  expect([held.status, await held.text(), headersOf(held)]).toEqual([304, '', { 'cache-control': 'private, no-cache', etag: `"${id}"`, 'x-content-type-options': 'nosniff' }])
  expect(vi.mocked(readUpload).mock.calls).toEqual([[sandboxId, { upload: id, cached: true }]])
  vi.mocked(readUpload).mockResolvedValue(undefined)
  expect((await asked(id, { 'if-none-match': `"${id}"` })).status, 'a validator opens nothing for a session of another sandbox').toBe(404)
  vi.mocked(readUpload).mockClear().mockResolvedValue({ pathname })
  await asked(id, { 'if-none-match': `"${randomUUID()}"` })
  expect(vi.mocked(readUpload).mock.calls).toEqual([[sandboxId, { upload: id, cached: false }]])
})

test('past the count of fetches the answer is 429 with nothing in it, and the store is not read', async () => {
  vi.mocked(readUpload).mockResolvedValue({ refused: 'limit' })
  const response = await asked()
  expect([response.status, await response.text(), headersOf(response)]).toEqual([429, '', { 'cache-control': 'no-store' }])
})

test('when the database does not answer, the answer is 503 with nothing in it and the log holds the cause alone', async () => {
  vi.mocked(getVisitor).mockRejectedValue(new Error('Failed query: select …', { cause: new Error('connect ECONNREFUSED') }))
  const log = vi.spyOn(console, 'error').mockImplementation(() => {})
  const response = await asked()
  expect([response.status, await response.text()]).toEqual([503, ''])
  expect(log.mock.calls).toEqual([['media: resting, because connect ECONNREFUSED']])
})
