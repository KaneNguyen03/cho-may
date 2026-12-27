import { connection } from 'next/server'
import { photo } from '../../../features/home/photos'
import { getActor } from '../../../server/auth/actor'
import { attemptUpload } from '../../../server/data/uploads'
import { bounds } from '../../../server/media/image'
import { accepting } from '../../../server/media/store'
import { receive, type UploadAnswer } from '../../../server/media/upload'

export const maxDuration = 30

type Refused = NonNullable<UploadAnswer['refused']> | 'origin'

const statuses: Partial<Record<Refused, number>> = { off: 404, origin: 403, nobody: 401, role: 403, missing: 403, full: 429, limit: 429, busy: 429, empty: 400, large: 413, type: 415, unavailable: 503 }
const refusal = (refused: Refused) => Response.json({ refused }, { status: statuses[refused] ?? 422, headers: { 'Cache-Control': 'no-store' } })

/**
 * True only for a request this site's own page sent. A route handler has no check of its own, unlike a server action, so this one makes the comparison
 * Next.js makes for an action, the `Origin` a browser sets against the host that was asked, and refuses a request without an `Origin`:
 * https://nextjs.org/docs/app/guides/data-security#allowed-origins-advanced. `Sec-Fetch-Site`, where a browser sends it, must agree.
 * The session cookie is `SameSite=Lax`, so a browser does not send it with a POST from another site in the first place.
 */
function fromThisSite(request: Request) {
  const origin = request.headers.get('origin') ?? ''
  const asked = request.headers.get('x-forwarded-host') ?? request.headers.get('host')
  const site = request.headers.get('sec-fetch-site') ?? 'same-origin'
  return URL.canParse(origin) && new URL(origin).host === asked && site === 'same-origin'
}

async function bytesOf(request: Request, most: number) {
  if (Number(request.headers.get('content-length') ?? 0) > most) return undefined
  const parts: Uint8Array[] = []
  let size = 0
  for await (const part of request.body ?? []) {
    size += part.length
    if (size > most) return undefined
    parts.push(part)
  }
  return Buffer.concat(parts)
}

/**
 * A seller sends one photograph as the body of the request: bytes alone, with no file name and no form around them, and a declared type that is never read.
 * With uploads off the route is not there. Who asks is learnt from `getActor()` only, and a seller's try is counted for their sandbox, before the body is read;
 * the body is read no further than the bound.
 */
export async function POST(request: Request) {
  await connection()
  if (!accepting()) return new Response(null, { status: 404 })
  if (!fromThisSite(request)) return refusal('origin')
  try {
    const actor = await getActor()
    const tried = await attemptUpload(actor)
    if (tried.refused) return refusal(tried.refused)
    const bytes = await bytesOf(request, bounds.bytes)
    if (!bytes) return refusal('large')
    const { upload, refused } = await receive(actor, bytes)
    return upload ? Response.json({ upload, ...photo(upload) }, { status: 201, headers: { 'Cache-Control': 'no-store' } }) : refusal(refused ?? 'unavailable')
  } catch (error) {
    const cause = error instanceof Error ? (error.cause ?? error) : error
    console.error(`upload: resting, because ${cause instanceof Error ? cause.message : cause}`)
    return refusal('unavailable')
  }
}
