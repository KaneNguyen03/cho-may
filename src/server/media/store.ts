import { mkdir, readdir, readFile, rm, stat, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { del, get, list, put } from '@vercel/blob'

export type Store = {
  put(pathname: string, bytes: Uint8Array): Promise<void>
  read(pathname: string): Promise<Uint8Array | undefined>
  remove(pathnames: string[]): Promise<void>
  list(): Promise<{ pathname: string; storedAt: Date }[]>
}
type Settings = Record<string, string | undefined>

const made = /^[0-9a-f-]{36}\/[0-9a-f-]{36}\.webp$/
const missing = (error: unknown) => error instanceof Error && 'code' in error && error.code === 'ENOENT'

function folderStore(folder: string): Store {
  const at = (pathname: string) => join(folder, pathname)
  return {
    async put(pathname, bytes) {
      await mkdir(dirname(at(pathname)), { recursive: true })
      await writeFile(at(pathname), bytes, { flag: 'wx' })
    },
    read: (pathname) =>
      readFile(at(pathname)).catch((error) => {
        if (missing(error)) return undefined
        throw error
      }),
    async remove(pathnames) {
      await Promise.all(pathnames.map((pathname) => rm(at(pathname), { force: true })))
    },
    async list() {
      const names = await readdir(folder, { recursive: true }).catch(() => [])
      const kept = names.filter((name) => made.test(name)).map(async (pathname) => ({ pathname, storedAt: (await stat(at(pathname))).mtime }))
      return Promise.all(kept)
    },
  }
}

/** The private Vercel Blob store connected to the project. The SDK finds it and signs in by itself; no token is read here: https://vercel.com/docs/vercel-blob/private-storage */
const blobStore: Store = {
  async put(pathname, bytes) {
    await put(pathname, Buffer.from(bytes), { access: 'private', contentType: 'image/webp' })
  },
  async read(pathname) {
    const found = await get(pathname, { access: 'private' })
    return found?.statusCode === 200 ? new Uint8Array(await new Response(found.stream).arrayBuffer()) : undefined
  },
  async remove(pathnames) {
    await del(pathnames)
  },
  async list() {
    const found: { pathname: string; storedAt: Date }[] = []
    let page = await list({ limit: 1_000 })
    for (let pages = 1; ; pages++) {
      found.push(...page.blobs.map(({ pathname, uploadedAt }) => ({ pathname, storedAt: uploadedAt })))
      if (!page.hasMore || pages === 3) return found
      page = await list({ limit: 1_000, cursor: page.cursor })
    }
  },
}

function guarded(store: Store): Store {
  const kindOf = (error: unknown) => (error instanceof Error ? (('code' in error && String(error.code)) || error.constructor.name) : 'unknown')
  const named = async <Done>(doing: string, pathnames: string[], work: () => Promise<Done>) => {
    if (!pathnames.every((each) => made.test(each))) throw new Error('the photo store keeps only names made by this site')
    try {
      return await work()
    } catch (error) {
      throw new Error(`the photo store could not ${doing}: ${kindOf(error)}`)
    }
  }
  return {
    put: (pathname, bytes) => named('store a file', [pathname], () => store.put(pathname, bytes)),
    read: (pathname) => named('read a file', [pathname], () => store.read(pathname)),
    remove: (pathnames) =>
      named('remove files', [], async () => {
        const mine = pathnames.filter((each) => made.test(each))
        if (mine.length > 0) await store.remove(mine)
      }),
    list: () => named('list its files', [], async () => (await store.list()).filter((each) => made.test(each.pathname))),
  }
}

/**
 * Where photographs are kept, or nothing. `BLOB_STORE_ID`, which Vercel sets when the owner connects a Blob store to the project, means that store;
 * otherwise `UPLOAD_DIR` names a local folder, for development and CI. With neither there is no store: nothing is uploaded and nothing is served.
 * Either store is held to the only names this site makes, `<sandbox id>/<photo id>.webp`, so nothing else is written, read or removed through it,
 * and a failure leaves it by its kind alone: a store's own message can carry the address of the store, which belongs in no log.
 */
export function theStore(settings: Settings = process.env): Store | undefined {
  if (settings.BLOB_STORE_ID) return guarded(blobStore)
  if (settings.UPLOAD_DIR) return guarded(folderStore(settings.UPLOAD_DIR))
}

/** Whether a seller may upload: there is a store, and `UPLOADS` is not `off`. Photographs already stored are still served and still removed when it is off. */
export const accepting = (settings: Settings = process.env) => settings.UPLOADS !== 'off' && Boolean(settings.BLOB_STORE_ID || settings.UPLOAD_DIR)
