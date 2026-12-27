import { randomUUID } from 'node:crypto'
import { mkdtempSync, readdirSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { build, cases, named } from '../../../../evals/golden/uploads/make.mjs'
import { getActor } from '../../../server/auth/actor'
import { attemptUpload, claimUpload, settleUpload } from '../../../server/data/uploads'
import { bounds } from '../../../server/media/image'
import { POST } from './route'

vi.mock('next/server', () => ({ connection: () => Promise.resolve() }))
vi.mock('../../../server/auth/actor', () => ({ getActor: vi.fn() }))
vi.mock('../../../server/data/uploads', () => ({ attemptUpload: vi.fn(), claimUpload: vi.fn(), settleUpload: vi.fn(), removeQueuedFiles: vi.fn(), unheldFiles: vi.fn() }))

type Case = { name: string; claims: { name: string; type: string }; made: unknown; expect: string | { width: number; height: number }; refusedWhile?: string }
const golden: Case[] = cases
const seller = { sandboxId: randomUUID(), userId: randomUUID(), role: 'seller' as const, shopId: randomUUID() }
const site = { origin: 'https://chomay.example', host: 'chomay.example' }
const statuses: Record<string, number> = { empty: 400, large: 413, type: 415 }
let folder: string
let pulled = 0

function unread(length?: number) {
  const body = new ReadableStream({ pull: () => void pulled++ }, { highWaterMark: 0 })
  const headers = { ...site, ...(length === undefined ? {} : { 'content-length': String(length) }) }
  return new Request('https://chomay.example/api/upload', { method: 'POST', headers, body, duplex: 'half' } as RequestInit)
}
const sent = (bytes: Uint8Array, headers: Record<string, string> = site) => POST(new Request('https://chomay.example/api/upload', { method: 'POST', headers, body: Buffer.from(bytes) }))
const files = () => readdirSync(folder, { recursive: true }).filter((name) => String(name).endsWith('.webp'))

beforeEach(() => {
  folder = mkdtempSync(join(tmpdir(), 'upload-route-'))
  pulled = 0
  vi.stubEnv('UPLOAD_DIR', folder)
  vi.mocked(getActor).mockReset().mockResolvedValue(seller)
  vi.mocked(attemptUpload).mockReset().mockImplementation(async (actor) => (!actor ? { refused: 'nobody' } : actor.role === 'seller' ? {} : { refused: 'role' }))
  vi.mocked(claimUpload).mockReset().mockImplementation(async (actor) => {
    const upload = randomUUID()
    return { upload, pathname: `${actor?.sandboxId}/${upload}.webp` }
  })
  vi.mocked(settleUpload).mockReset().mockImplementation(async (_, typed) => ({ upload: (typed as { upload: string }).upload }))
})
afterEach(() => {
  vi.unstubAllEnvs()
  vi.restoreAllMocks()
  rmSync(folder, { recursive: true, force: true })
})

test.each([[{ UPLOAD_DIR: undefined }], [{ UPLOADS: 'off' }], [{ UPLOAD_DIR: undefined, BLOB_STORE_ID: 'store_made_up', UPLOADS: 'off' }]])('with %j the route is not there: 404 with nothing in it, before anyone is asked who they are and before a byte is read', async (settings) => {
  for (const [name, value] of Object.entries(settings)) vi.stubEnv(name, value)
  const response = await POST(unread(10))
  expect([response.status, await response.text()]).toEqual([404, ''])
  expect([vi.mocked(getActor).mock.calls.length, pulled]).toEqual([0, 0])
})

test.each([
  ['no Origin', { host: 'chomay.example' }],
  ['the Origin of another site', { origin: 'https://evil.example', host: 'chomay.example' }],
  ['an Origin that is "null"', { origin: 'null', host: 'chomay.example' }],
  ['another port of the same name', { origin: 'https://chomay.example:8443', host: 'chomay.example' }],
  ['a name that only starts like this site\'s', { origin: 'https://chomay.example.evil.example', host: 'chomay.example' }],
  ['the host the proxy was asked for, not the one behind it', { origin: 'https://internal.example', host: 'internal.example', 'x-forwarded-host': 'chomay.example' }],
  ['a browser that says the request crosses sites', { ...site, 'sec-fetch-site': 'cross-site' }],
  ['a browser that says the request comes from a sister site', { ...site, 'sec-fetch-site': 'same-site' }],
])('a request with %s is refused as from another site, before anyone is asked who they are', async (_, headers) => {
  const response = await sent(new Uint8Array([1]), headers)
  expect([response.status, await response.json()]).toEqual([403, { refused: 'origin' }])
  expect(getActor).not.toHaveBeenCalled()
})

test.each([[undefined, 401, 'nobody'], [{ ...seller, role: 'buyer' as const }, 403, 'role'], [{ ...seller, role: 'admin' as const }, 403, 'role']])('as %j the answer is %i "%s", and the body is never read', async (actor, status, refused) => {
  vi.mocked(getActor).mockResolvedValue(actor)
  const response = await POST(unread(10))
  expect([response.status, await response.json(), pulled]).toEqual([status, { refused }, 0])
  expect(claimUpload).not.toHaveBeenCalled()
})

test('a sandbox past its tries of the hour is answered 429 before a byte of the body is read, and every try of a seller is counted before the body', async () => {
  vi.mocked(attemptUpload).mockResolvedValueOnce({ refused: 'busy' })
  const refused = await POST(unread(10))
  expect([refused.status, await refused.json(), pulled]).toEqual([429, { refused: 'busy' }, 0])
  expect(claimUpload).not.toHaveBeenCalled()
  await sent(new Uint8Array([1]))
  expect(vi.mocked(attemptUpload).mock.calls).toEqual([[seller], [seller]])
})

test('a body that declares more than the bound is refused unread, and one that hides its length is read no further than the bound', async () => {
  const declared = await POST(unread(bounds.bytes + 1))
  expect([declared.status, await declared.json(), pulled]).toEqual([413, { refused: 'large' }, 0])
  const megabyte = new Uint8Array(1024 * 1024)
  const endless = new ReadableStream({ pull: (controller) => (pulled++, controller.enqueue(megabyte)) }, { highWaterMark: 0 })
  const hidden = await POST(new Request('https://chomay.example/api/upload', { method: 'POST', headers: site, body: endless, duplex: 'half' } as RequestInit))
  expect([hidden.status, await hidden.json()]).toEqual([413, { refused: 'large' }])
  expect(pulled).toBe(4)
  expect(claimUpload).not.toHaveBeenCalled()
})

test.each(golden.filter((each) => typeof each.expect === 'string' && !each.refusedWhile).map((each) => [each.name, each.claims.type, each.expect as string, each] as const))(
  'the golden file %s, declared as %s, is refused as "%s" whatever it is declared to be, and costs the database and the store nothing',
  async (_, type, refused, each) => {
    const response = await sent(await build(each), { ...site, 'content-type': type, 'x-file-name': each.claims.name })
    expect([response.status, await response.json()]).toEqual([statuses[refused] ?? 422, { refused }])
    expect(response.headers.get('cache-control')).toBe('no-store')
    expect([vi.mocked(claimUpload).mock.calls.length, vi.mocked(settleUpload).mock.calls.length, files()]).toEqual([0, 0, []])
  },
)

test.each(golden.filter((each) => typeof each.expect !== 'string').map((each) => [each.name, each.claims.type, each] as const))('the golden file %s, declared as %s, is stored under a name that holds nothing of its own', async (_, type, each) => {
  const response = await sent(await build(each), { ...site, 'content-type': type, 'x-file-name': each.claims.name })
  const { upload, ...shown } = await response.json()
  expect([response.status, response.headers.get('cache-control')]).toEqual([201, 'no-store'])
  expect(shown).toEqual({ src: `/api/media/${upload}` })
  expect(files()).toEqual([join(seller.sandboxId, `${upload}.webp`)])
  expect(vi.mocked(settleUpload).mock.calls).toEqual([[seller, { upload, stored: { ...(each.expect as object), bytes: expect.any(Number) } }]])
})

test('a file damaged inside is refused once it is decoded, and its place is given back', async () => {
  const response = await sent(await named('png-with-damaged-data'))
  expect([response.status, await response.json(), files()]).toEqual([422, { refused: 'broken' }, []])
  expect(vi.mocked(settleUpload).mock.calls).toEqual([[seller, { upload: expect.any(String) }]])
})

test.each([['full', 429], ['limit', 429], ['missing', 403]] as const)('a claim refused as "%s" is answered %i and nothing is decoded or stored', async (refused, status) => {
  vi.mocked(claimUpload).mockResolvedValue({ refused })
  const response = await sent(await named('webp'))
  expect([response.status, await response.json(), files()]).toEqual([status, { refused }, []])
})

test('when the database does not answer, the answer is 503 and the log holds the cause alone', async () => {
  vi.mocked(getActor).mockRejectedValue(new Error('Failed query: select …', { cause: new Error('connect ECONNREFUSED') }))
  const log = vi.spyOn(console, 'error').mockImplementation(() => {})
  const response = await sent(new Uint8Array([1]))
  expect([response.status, await response.json()]).toEqual([503, { refused: 'unavailable' }])
  expect(log.mock.calls).toEqual([['upload: resting, because connect ECONNREFUSED']])
})
