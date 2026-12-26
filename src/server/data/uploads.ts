import { randomUUID } from 'node:crypto'
import { and, asc, eq, inArray, isNotNull, isNull, sql } from 'drizzle-orm'
import type { NodePgQueryResultHKT } from 'drizzle-orm/node-postgres'
import type { PgDatabase } from 'drizzle-orm/pg-core'
import { z } from 'zod'
import { getDb } from '../db/client'
import type * as schema from '../db/schema'
import { sandboxes, shops, uploadRemovals, uploads } from '../db/schema'
import { uploadsPerSandbox, withinLimit } from './limits'
import { Refusal, stillOpen, unlessRefused } from './sandbox'
import { selling } from './shops'
import type { Actor } from './users'

type Database = PgDatabase<NodePgQueryResultHKT, typeof schema>

export type UploadRefusal = 'invalid' | 'nobody' | 'role' | 'missing' | 'full' | 'limit'
export type Claim = { upload?: string; pathname?: string; refused?: UploadRefusal }

const named = z.object({ upload: z.uuid() })
const settled = named.extend({ stored: z.object({ bytes: z.number().int().min(1), width: z.number().int().min(1), height: z.number().int().min(1) }).optional() })
const asked = named.extend({ cached: z.boolean().optional() })

/** Where a photograph is kept: under its sandbox, by an id made here from 122 random bits. Nothing a browser sends is part of it. */
export const pathnameOf = (sandboxId: string, id: string) => `${sandboxId}/${id}.webp`

/**
 * A seller with a shop of their own takes one of the sandbox's six places for a photograph, before a byte is decoded or stored.
 * The places are counted with the sandbox's row held, so requests sent together cannot take a seventh, and the day's count for everyone is taken in the same step:
 * a claim that is refused takes neither.
 */
export async function claimUpload(actor: Actor | undefined, db: Database = getDb()): Promise<Claim> {
  if (!actor) return { refused: 'nobody' }
  if (actor.role !== 'seller') return { refused: 'role' }
  return unlessRefused<Claim, UploadRefusal>(db, async (tx) => {
    await tx.execute(sql`select 1 from ${sandboxes} where ${sandboxes.id} = ${actor.sandboxId} for no key update`)
    const [shop] = await tx.select({ id: shops.id }).from(shops).where(and(eq(shops.sandboxId, actor.sandboxId), eq(shops.ownerId, actor.userId), selling(actor)))
    if (!shop) throw new Refusal('missing')
    const free = await tx.execute<{ place: number }>(sql`
      select place from generate_series(1, ${uploadsPerSandbox}::int) place
      where place not in (select ${uploads.place} from ${uploads} where ${uploads.sandboxId} = ${actor.sandboxId}) order by place limit 1`)
    if (!free.rows[0]) throw new Refusal('full')
    if (!(await withinLimit(tx, 'uploadOverall', 'everyone'))) throw new Refusal('limit')
    const upload = randomUUID()
    const pathname = pathnameOf(actor.sandboxId, upload)
    await tx.insert(uploads).values({ sandboxId: actor.sandboxId, id: upload, ownerId: actor.userId, place: free.rows[0].place, pathname })
    return { upload, pathname }
  })
}

/**
 * Ends a claim of the actor's own. With what was stored, the photograph can be shown and chosen; without it, the place is given back.
 * Nobody else's claim is reached, and a photograph already stored is never changed.
 */
export async function settleUpload(actor: Actor | undefined, typed: unknown, db: Database = getDb()): Promise<{ upload?: string; refused?: UploadRefusal }> {
  const ending = settled.safeParse(typed)
  if (!ending.success) return { refused: 'invalid' }
  if (!actor) return { refused: 'nobody' }
  if (actor.role !== 'seller') return { refused: 'role' }
  const { upload, stored } = ending.data
  const claimed = and(eq(uploads.sandboxId, actor.sandboxId), eq(uploads.id, upload), eq(uploads.ownerId, actor.userId), isNull(uploads.bytes), stillOpen(actor.sandboxId))
  const ended = stored ? await db.update(uploads).set(stored).where(claimed).returning({ upload: uploads.id }) : await db.delete(uploads).where(claimed).returning({ upload: uploads.id })
  return ended[0] ?? { refused: 'missing' }
}

/**
 * The stored photograph a session of this sandbox asks for, as the place it is kept at. Another sandbox's photograph, one of a sandbox that has ended,
 * a claim not yet stored and an id that is not one are missing alike. A browser that already holds the photograph is told so and nothing is counted;
 * a fetch from the store is counted for the sandbox and then for everyone, so that no visitor can use up what the store gives in a month.
 */
export async function readUpload(sandboxId: string | undefined, typed: unknown, db: Database = getDb()): Promise<{ pathname?: string; refused?: 'limit' } | undefined> {
  const wanted = asked.safeParse(typed)
  if (!wanted.success || !sandboxId) return undefined
  const [found] = await db
    .select({ pathname: uploads.pathname })
    .from(uploads)
    .where(and(eq(uploads.sandboxId, sandboxId), eq(uploads.id, wanted.data.upload), isNotNull(uploads.bytes), stillOpen(sandboxId)))
  if (!found || wanted.data.cached) return found
  if (!(await withinLimit(db, 'media', sandboxId)) || !(await withinLimit(db, 'mediaOverall', 'everyone'))) return { refused: 'limit' }
  return found
}

/**
 * Hands the remover the files whose rows are gone, oldest first, and forgets each only once it is removed: when the remover fails they stay queued for the next run.
 * A file is queued by the database itself when its row goes, whatever removed the row, under the exact place that row held, so one sandbox's ending can never name another's file.
 */
export async function removeQueuedFiles(remove: (pathnames: string[]) => Promise<void>, db: Database = getDb()) {
  const due = await db.select({ pathname: uploadRemovals.pathname }).from(uploadRemovals).orderBy(asc(uploadRemovals.queuedAt)).limit(200)
  const pathnames = due.map((each) => each.pathname)
  if (pathnames.length === 0) return 0
  await remove(await unheldFiles(pathnames, db))
  await db.delete(uploadRemovals).where(inArray(uploadRemovals.pathname, pathnames))
  return pathnames.length
}

/** Of the files named, the ones no row holds: nothing points at them, so nobody can be shown them. A file a row still holds is never handed to a remover. */
export async function unheldFiles(pathnames: string[], db: Database = getDb()) {
  if (pathnames.length === 0) return []
  const held = await db.select({ pathname: uploads.pathname }).from(uploads).where(inArray(uploads.pathname, pathnames))
  const kept = new Set(held.map((each) => each.pathname))
  return pathnames.filter((each) => !kept.has(each))
}
