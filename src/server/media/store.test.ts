import { randomUUID } from 'node:crypto'
import { mkdtempSync, readdirSync, rmSync, utimesSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { del, get, list, put } from '@vercel/blob'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { accepting, theStore } from './store'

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
  expect(vi.mocked(put).mock.calls).toEqual([[name, Buffer.from(picture), { access: 'private', contentType: 'image/webp' }]])
  expect(vi.mocked(get).mock.calls).toEqual([[name, { access: 'private' }], [name, { access: 'private' }]])
  expect(vi.mocked(del).mock.calls).toEqual([[[name]]])
})

test('a listing of the Blob store stops after three pages, so one clean-up costs at most three operations', async () => {
  vi.mocked(list).mockResolvedValue({ blobs: [], hasMore: true, cursor: 'next' } as never)
  await theStore({ BLOB_STORE_ID: 'store_made_up' })?.list()
  expect(vi.mocked(list).mock.calls).toEqual([[{ limit: 1_000 }], [{ limit: 1_000, cursor: 'next' }], [{ limit: 1_000, cursor: 'next' }]])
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
