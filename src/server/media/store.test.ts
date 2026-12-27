import { randomUUID } from 'node:crypto'
import { mkdtempSync, readdirSync, rmSync, utimesSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { del, get, list, put } from '@vercel/blob'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { accepting, deadlines, theStore } from './store'

vi.mock('@vercel/blob', () => ({ put: vi.fn(), get: vi.fn(), del: vi.fn(), list: vi.fn() }))

const aName = () => `${randomUUID()}/${randomUUID()}.webp`
const picture = new Uint8Array([82, 73, 70, 70, 1, 2, 3])
const notOurs = ['../outside.webp', '/etc/passwd', `${randomUUID()}/../../x.webp`, `${randomUUID()}/${randomUUID()}.svg`, `${randomUUID()}/ảnh của tôi.webp`, `${randomUUID()}/${randomUUID()}.webp xxkhac`, '']
let folder: string

beforeEach(() => {
  folder = mkdtempSync(join(tmpdir(), 'photo-store-'))
  vi.clearAllMocks()
})
afterEach(() => rmSync(folder, { recursive: true, force: true }))

test.each([
  [{}, false, false],
  [{ UPLOADS: 'on' }, false, false],
  [{ UPLOAD_DIR: '' }, false, false],
  [{ BLOB_STORE_ID: '' }, false, false],
  [{ BLOB_READ_WRITE_TOKEN: 'a-token-alone-turns-nothing-on' }, false, false],
  [{ UPLOAD_DIR: 'a-folder' }, true, true],
  [{ BLOB_STORE_ID: 'store_made_up' }, true, true],
  [{ BLOB_STORE_ID: 'store_made_up', UPLOADS: 'off' }, true, false],
  [{ UPLOAD_DIR: 'a-folder', UPLOADS: 'off' }, true, false],
])('with %j there is a store: %s, and uploads are taken: %s', (settings, stored, taken) => {
  expect(Boolean(theStore(settings))).toBe(stored)
  expect(accepting(settings)).toBe(taken)
})

test('the folder store keeps a file under the name it is given, reads it back, lists it and removes it, and removing a file that is gone is no failure', async () => {
  const store = theStore({ UPLOAD_DIR: folder })
  const [one, two] = [aName(), aName()]
  await store?.put(one, picture)
  await store?.put(two, picture)
  expect(await store?.read(one)).toEqual(Buffer.from(picture))
  expect((await store?.list())?.map((each) => each.pathname).toSorted()).toEqual([one, two].toSorted())
  await store?.remove([one, aName()])
  expect(await store?.read(one)).toBeUndefined()
  expect((await store?.list())?.map((each) => each.pathname)).toEqual([two])
  expect((await store?.list())?.[0].storedAt.getTime()).toBeGreaterThan(Date.now() - 60_000)
})

test('a name is written once: a second file under it is refused and the first one stays', async () => {
  const store = theStore({ UPLOAD_DIR: folder })
  const name = aName()
  await store?.put(name, picture)
  await expect(store?.put(name, new Uint8Array([9]))).rejects.toThrow('the photo store could not store a file: EEXIST')
  expect(await store?.read(name)).toEqual(Buffer.from(picture))
})

test.each(notOurs)('a name this site did not make, %j, is never written or read, is left alone by a removal and is left out of a listing', async (name) => {
  for (const store of [theStore({ UPLOAD_DIR: folder }), theStore({ BLOB_STORE_ID: 'store_made_up' })]) {
    await expect(store?.put(name, picture)).rejects.toThrow('the photo store keeps only names made by this site')
    await expect(store?.read(name)).rejects.toThrow('the photo store keeps only names made by this site')
    await store?.remove([name])
  }
  expect([readdirSync(folder), readdirSync(join(folder, '..')).filter((each) => each.endsWith('.webp') || each.endsWith('.svg'))]).toEqual([[], []])
  expect([put, get, del].map((called) => vi.mocked(called).mock.calls.length)).toEqual([0, 0, 0])
  vi.mocked(list).mockResolvedValue({ blobs: [{ pathname: name, uploadedAt: new Date() }], hasMore: false } as never)
  expect(await theStore({ BLOB_STORE_ID: 'store_made_up' })?.list()).toEqual([])
})

test('the Blob store is asked as a private store, by name, with a fixed type, and hands on no address of the store', async () => {
  const store = theStore({ BLOB_STORE_ID: 'store_made_up' })
  const name = aName()
  const uploadedAt = new Date(Date.now() - 7_200_000)
  vi.mocked(get).mockResolvedValueOnce({ statusCode: 200, stream: new Response(picture).body } as never).mockResolvedValueOnce(null)
  vi.mocked(list).mockResolvedValue({ blobs: [{ pathname: name, uploadedAt, url: `https://made-up.private.blob.example/${name}` }], hasMore: false } as never)
  await store?.put(name, picture)
  expect([await store?.read(name), await store?.read(name)]).toEqual([picture, undefined])
  await store?.remove([name, 'not-ours'])
  await store?.remove(['not-ours'])
  expect(await store?.list()).toEqual([{ pathname: name, storedAt: uploadedAt }])
  const inTime = { abortSignal: expect.any(AbortSignal) }
  expect(vi.mocked(put).mock.calls).toEqual([[name, Buffer.from(picture), { access: 'private', contentType: 'image/webp', ...inTime }]])
  expect(vi.mocked(get).mock.calls).toEqual([[name, { access: 'private', ...inTime }], [name, { access: 'private', ...inTime }]])
  expect(vi.mocked(del).mock.calls).toEqual([[[name], inTime]])
})

test('a listing of the Blob store stops after three pages, so one clean-up costs at most three operations', async () => {
  vi.mocked(list).mockResolvedValue({ blobs: [], hasMore: true, cursor: 'next' } as never)
  await theStore({ BLOB_STORE_ID: 'store_made_up' })?.list()
  const inTime = { abortSignal: expect.any(AbortSignal) }
  expect(vi.mocked(list).mock.calls).toEqual([[{ limit: 1_000, ...inTime }], [{ limit: 1_000, cursor: 'next', ...inTime }], [{ limit: 1_000, cursor: 'next', ...inTime }]])
})

test('a failure of the store is told by its kind alone, never by a message that could carry the address of the store', async () => {
  vi.mocked(get).mockRejectedValue(Object.assign(new Error('getaddrinfo ENOTFOUND made-up-store-id.private.blob.example'), { code: 'ENOTFOUND' }))
  vi.mocked(put).mockRejectedValue(new (class BlobStoreSuspendedError extends Error {})('Vercel Blob: the store made-up-store-id is suspended'))
  const store = theStore({ BLOB_STORE_ID: 'store_made_up' })
  await expect(store?.read(aName())).rejects.toThrow(/^the photo store could not read a file: ENOTFOUND$/)
  await expect(store?.put(aName(), picture)).rejects.toThrow(/^the photo store could not store a file: BlobStoreSuspendedError$/)
})

test('a listing skips a file older than its folder remembers nothing of: a folder that is not there lists nothing', async () => {
  expect(await theStore({ UPLOAD_DIR: join(folder, 'never-made') })?.list()).toEqual([])
  const store = theStore({ UPLOAD_DIR: folder })
  const name = aName()
  await store?.put(name, picture)
  utimesSync(join(folder, name), new Date(0), new Date(86_400_000))
  expect(await store?.list()).toEqual([{ pathname: name, storedAt: new Date(86_400_000) }])
})

test('every call to the Blob store carries a deadline: a store that never answers is given up at it, told by its kind alone, and retried no further', async () => {
  const untilGivenUp = (signal?: AbortSignal) => new Promise<never>((_, reject) => (signal ? signal.addEventListener('abort', () => reject(signal.reason)) : reject(new Error('the call carried no deadline'))))
  vi.mocked(put).mockImplementation((_, __, options) => untilGivenUp(options.abortSignal))
  vi.mocked(get).mockImplementation((_, options) => untilGivenUp(options.abortSignal))
  vi.mocked(del).mockImplementation((_, options) => untilGivenUp(options?.abortSignal))
  vi.mocked(list).mockImplementation((options) => untilGivenUp(options?.abortSignal))
  const before = { ...deadlines }
  Object.assign(deadlines, { put: 40, read: 40, remove: 40, list: 40 })
  const store = theStore({ BLOB_STORE_ID: 'store_made_up' })
  const began = Date.now()
  await expect(store?.put(aName(), picture)).rejects.toThrow(/^the photo store could not store a file: TimeoutError$/)
  await expect(store?.read(aName())).rejects.toThrow(/^the photo store could not read a file: TimeoutError$/)
  await expect(store?.remove([aName()])).rejects.toThrow(/^the photo store could not remove files: TimeoutError$/)
  await expect(store?.list()).rejects.toThrow(/^the photo store could not list its files: TimeoutError$/)
  expect(Date.now() - began).toBeLessThan(2_000)
  Object.assign(deadlines, before)
  expect(before, 'each deadline is well under the 30 and 10 seconds the two functions may run').toEqual({ put: 8_000, read: 5_000, remove: 8_000, list: 8_000 })
})

test('the SDK is told to try a failed call again twice, not ten times, unless the owner has set another number', () => {
  vi.stubEnv('VERCEL_BLOB_RETRIES', undefined)
  theStore({ BLOB_STORE_ID: 'store_made_up' })
  expect(process.env.VERCEL_BLOB_RETRIES).toBe('2')
  vi.stubEnv('VERCEL_BLOB_RETRIES', '0')
  theStore({ BLOB_STORE_ID: 'store_made_up' })
  expect(process.env.VERCEL_BLOB_RETRIES).toBe('0')
  vi.unstubAllEnvs()
})

test('a removal of many names goes to the store two hundred at a time', async () => {
  vi.mocked(del).mockResolvedValue(undefined)
  await theStore({ BLOB_STORE_ID: 'store_made_up' })?.remove(Array.from({ length: 450 }, aName))
  expect(vi.mocked(del).mock.calls.map(([names]) => names.length)).toEqual([200, 200, 50])
})

test.each([
  [new (class BlobError extends Error {})('Vercel Blob: Failed to fetch blob: 403 Forbidden'), 'BlobError 403'],
  [new (class BlobError extends Error {})('Vercel Blob: No blob credentials found. Pass a `token` option, set `BLOB_READ_WRITE_TOKEN`, or use `oidcToken`'), 'BlobError, no credentials'],
  [new (class BlobError extends Error {})('Vercel Blob: Failed to fetch blob: 401 Unauthorized at https://made-up-store-id.private.blob.example/x'), 'BlobError 401'],
  [new (class BlobStoreSuspendedError extends Error {})('Vercel Blob: This store has been suspended.'), 'BlobStoreSuspendedError'],
])('a failure of the SDK is told by its class and, where its message holds one, the three digits of the answer or that no credential was found: %s', async (thrown, kind) => {
  vi.mocked(get).mockRejectedValue(thrown)
  await expect(theStore({ BLOB_STORE_ID: 'store_made_up' })?.read(aName())).rejects.toThrow(new RegExp(`^the photo store could not read a file: ${kind}$`))
})

test.each(['off', 'OFF', 'Off', ' off ', 'off\n'])('UPLOADS=%j turns uploads off, and anything else leaves them to the store', (value) => {
  expect(accepting({ UPLOAD_DIR: 'a-folder', UPLOADS: value })).toBe(false)
  expect(accepting({ BLOB_STORE_ID: 'store_made_up', UPLOADS: value })).toBe(false)
  expect([accepting({ UPLOAD_DIR: 'a-folder', UPLOADS: 'on' }), accepting({ UPLOAD_DIR: 'a-folder', UPLOADS: '' }), accepting({ UPLOAD_DIR: 'a-folder', UPLOADS: 'offline' })]).toEqual([true, true, true])
})
