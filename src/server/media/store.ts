import { mkdir, readdir, readFile, rm, stat, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'

export type Store = {
  put(pathname: string, bytes: Uint8Array): Promise<void>
  read(pathname: string): Promise<Uint8Array | undefined>
  remove(pathnames: string[]): Promise<void>
  list(): Promise<{ pathname: string; storedAt: Date }[]>
}
type Settings = Record<string, string | undefined>

const made = /^[0-9a-f-]{36}\/[0-9a-f-]{36}\.webp$/

/** How long one call to the store may take, in milliseconds: each well under the 30 and 10 seconds the upload and a fetch may run, so a store that does not answer ends in words, not in a killed function. */
export const deadlines = { put: 8_000, read: 5_000, remove: 8_000, list: 8_000 }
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

/**
 * The private Vercel Blob store connected to the project. The SDK finds it and signs in by itself; no token is read here: https://vercel.com/docs/vercel-blob/private-storage
 * The SDK is loaded when a call is made and not before, so a site with uploads off never loads it. Every call carries a deadline, at which the SDK stops and tries no more.
 */
const sdk = () => import('@vercel/blob')
const blobStore: Store = {
  async put(pathname, bytes) {
    const { put } = await sdk()
    await put(pathname, Buffer.from(bytes), { access: 'private', contentType: 'image/webp', abortSignal: AbortSignal.timeout(deadlines.put) })
  },
  async read(pathname) {
    const { get } = await sdk()
    const found = await get(pathname, { access: 'private', abortSignal: AbortSignal.timeout(deadlines.read) })
    return found?.statusCode === 200 ? new Uint8Array(await new Response(found.stream).arrayBuffer()) : undefined
  },
  async remove(pathnames) {
    const { del } = await sdk()
    await del(pathnames, { abortSignal: AbortSignal.timeout(deadlines.remove) })
  },
  async list() {
    const { list } = await sdk()
    const found: { pathname: string; storedAt: Date }[] = []
    let page = await list({ limit: 1_000, abortSignal: AbortSignal.timeout(deadlines.list) })
    for (let pages = 1; ; pages++) {
      found.push(...page.blobs.map(({ pathname, uploadedAt }) => ({ pathname, storedAt: uploadedAt })))
      if (!page.hasMore || pages === 3) return found
      page = await list({ limit: 1_000, cursor: page.cursor, abortSignal: AbortSignal.timeout(deadlines.list) })
    }
  },
}

function guarded(store: Store): Store {
  const kindOf = (error: unknown) => {
    if (!(error instanceof Error)) return 'unknown'
    const kind = error.name !== 'Error' ? error.name : ('code' in error && String(error.code)) || error.constructor.name
    const answered = /No blob credentials found/.test(error.message) ? ', no credentials' : (/: ([1-5]\d\d) /.exec(error.message)?.[1] ?? '')
    return `${kind}${answered.startsWith(',') ? answered : answered && ` ${answered}`}`
  }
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
        for (let sent = 0; sent < mine.length; sent += 200) await store.remove(mine.slice(sent, sent + 200))
      }),
    list: () => named('list its files', [], async () => (await store.list()).filter((each) => made.test(each.pathname))),
  }
}

/**
 * Where photographs are kept, or nothing. `BLOB_STORE_ID`, which Vercel sets when the owner connects a Blob store to the project, means that store;
 * otherwise `UPLOAD_DIR` names a local folder, for development and CI. With neither there is no store: nothing is uploaded and nothing is served.
 * Either store is held to the only names this site makes, `<sandbox id>/<photo id>.webp`, so nothing else is written, read or removed through it,
 * a removal goes out two hundred names at a time, and a failure leaves it by its kind alone, with the three digits of the store's answer where there are any:
 * a store's own message can carry the address of the store, which belongs in no log.
 * The SDK tries a failed call ten times unless `VERCEL_BLOB_RETRIES` says otherwise, the only way it takes that number, so it is set to two here
 * unless the owner has set it: https://vercel.com/docs/vercel-blob/using-blob-sdk
 */
export function theStore(settings: Settings = process.env): Store | undefined {
  if (settings.BLOB_STORE_ID) {
    process.env.VERCEL_BLOB_RETRIES ??= '2'
    return guarded(blobStore)
  }
  if (settings.UPLOAD_DIR) return guarded(folderStore(settings.UPLOAD_DIR))
}

/** Whether a seller may upload: there is a store, and `UPLOADS` is not `off`, in any case and with or without space around it. Photographs already stored are still served and still removed when it is off. */
export const accepting = (settings: Settings = process.env) => settings.UPLOADS?.trim().toLowerCase() !== 'off' && Boolean(settings.BLOB_STORE_ID || settings.UPLOAD_DIR)
