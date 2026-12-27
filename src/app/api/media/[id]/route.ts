import { connection } from 'next/server'
import { getVisitor } from '../../../../server/auth/actor'
import { readUpload } from '../../../../server/data/uploads'
import { theStore } from '../../../../server/media/store'

export const maxDuration = 10

const anId = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/
const notFound = () => new Response(null, { status: 404, headers: { 'Cache-Control': 'no-store' } })
const headers = (etag: string) => ({ ETag: etag, 'Cache-Control': 'private, no-cache', 'X-Content-Type-Options': 'nosniff' })

/**
 * One stored photograph, to a session of the sandbox that holds it and to nobody else: without that session, for another sandbox's photograph
 * and for an id that is not one the answer is the same "not found". The bytes come through this function and never by a redirect, so no address of the store,
 * which would work without the session, reaches a browser. The type is fixed, never sniffed, and the name is this site's own.
 * `private` keeps the answer out of shared caches and `no-cache` makes a browser ask again each time, as Vercel advises for a private store,
 * so a photograph is not shown after its session has gone: https://vercel.com/docs/vercel-blob/private-storage#caching
 * An id names one picture for ever, so it is its own validator, and a browser that already holds the picture costs the store nothing.
 */
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  await connection()
  const [{ id }, store] = [await params, theStore()]
  if (!store || !anId.test(id)) return notFound()
  const etag = `"${id}"`
  const cached = request.headers.get('if-none-match') === etag
  try {
    const found = await readUpload((await getVisitor())?.sandboxId, { upload: id, cached })
    if (!found) return notFound()
    if (found.refused || !found.pathname) return new Response(null, { status: 429, headers: { 'Cache-Control': 'no-store' } })
    if (cached) return new Response(null, { status: 304, headers: headers(etag) })
    const bytes = await store.read(found.pathname)
    if (!bytes) return notFound()
    return new Response(Buffer.from(bytes), {
      headers: { ...headers(etag), 'Content-Type': 'image/webp', 'Content-Length': String(bytes.length), 'Content-Disposition': 'inline; filename="photo.webp"' },
    })
  } catch (error) {
    const cause = error instanceof Error ? (error.cause ?? error) : error
    console.error(`media: resting, because ${cause instanceof Error ? cause.message : cause}`)
    return new Response(null, { status: 503, headers: { 'Cache-Control': 'no-store' } })
  }
}
