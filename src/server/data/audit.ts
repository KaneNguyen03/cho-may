import { and, asc, count, desc, eq, sql } from 'drizzle-orm'
import type { NodePgQueryResultHKT } from 'drizzle-orm/node-postgres'
import { alias, type PgDatabase } from 'drizzle-orm/pg-core'
import { z } from 'zod'
import { getDb } from '../db/client'
import type * as schema from '../db/schema'
import { auditAction, auditLog, auditTarget, categories, orders, products, reviews, sandboxes, shops, users, vouchers } from '../db/schema'
import { adminActionsPerSandbox } from './limits'
import { Refusal, writtenHere } from './sandbox'
import type { Actor } from './users'

type Database = PgDatabase<NodePgQueryResultHKT, typeof schema>

export type AuditAction = (typeof auditAction.enumValues)[number]
export type AuditEntry = { action: AuditAction; targetType: (typeof auditTarget.enumValues)[number]; targetId: string; detail?: string | null }

export const auditToAPage = 20
export const longestDetail = 200

const asked = z.object({ page: z.number().int().min(1).max(1_000).optional() })

/** Holds for an actor who may administer: an active user with the admin's role, in a sandbox that is open and is not the template. */
export const administering = (actor: Actor) => sql`exists (
  select 1 from ${users} join ${sandboxes} on ${sandboxes.id} = ${users.sandboxId}
  where ${users.sandboxId} = ${actor.sandboxId} and ${users.id} = ${actor.userId}
    and ${users.status} = 'active' and ${users.role} = 'admin'
    and not ${sandboxes.isTemplate} and ${sandboxes.expiresAt} > now()
)`

/**
 * The last step of every change an admin makes, inside the transaction that makes it: the line of the log that says who did what to which row.
 * It takes the sandbox's own row, so two admins of one sandbox act one after the other, and only then asks, in statements of their own,
 * whether the actor still administers and whether the sandbox has lines left. A refusal here undoes the change it would have recorded.
 */
export async function record(tx: Database, actor: Actor, entry: AuditEntry) {
  await tx.execute(sql`select 1 from ${sandboxes} where ${sandboxes.id} = ${actor.sandboxId} for no key update`)
  const still = await tx.execute(sql`select 1 where ${administering(actor)}`)
  if (still.rows.length === 0) throw new Refusal('missing')
  const written = await tx.$count(auditLog, and(eq(auditLog.sandboxId, actor.sandboxId), writtenHere(auditLog)))
  if (written >= adminActionsPerSandbox) throw new Refusal('spent')
  await tx.insert(auditLog).values({ sandboxId: actor.sandboxId, actorId: actor.userId, ...entry })
}

/**
 * A page of what the admins of the actor's own sandbox did, newest first, twenty to a page, and how many lines there are.
 * Each line names its admin and what it was done to, as that account, product, shop, category or code is called now; a hidden rating is named by its product, a cancelled order by whom it was sent to, and a deleted category by the name its line kept. Anyone who is not an admin of that sandbox is answered "missing".
 */
export async function readAudit(actor: Actor | undefined, typed: unknown = {}, db: Database = getDb()) {
  const wanted = asked.safeParse(typed)
  if (actor?.role !== 'admin' || !wanted.success) return { entries: [], held: 0, refused: 'missing' as const }
  const [by, target] = [alias(users, 'by'), alias(users, 'target')]
  const mine = and(eq(auditLog.sandboxId, actor.sandboxId), administering(actor))
  const [{ held }] = await db.select({ held: count() }).from(auditLog).where(mine)
  const of = (table: typeof products | typeof shops | typeof reviews | typeof categories | typeof vouchers | typeof orders) => sql`${table}.sandbox_id = ${auditLog}.sandbox_id and ${table}.id = ${auditLog}.target_id`
  const named = sql<string | null>`case ${auditLog}.target_type
    when 'product' then (select ${products}.title from ${products} where ${of(products)})
    when 'shop' then (select ${shops}.name from ${shops} where ${of(shops)})
    when 'review' then (select ${products}.title from ${reviews} join ${products} on ${products}.sandbox_id = ${reviews}.sandbox_id and ${products}.id = ${reviews}.product_id where ${of(reviews)})
    when 'category' then (select ${categories}.name_vi from ${categories} where ${of(categories)})
    when 'voucher' then (select ${vouchers}.code from ${vouchers} where ${of(vouchers)})
    when 'order' then (select ${orders}.recipient from ${orders} where ${of(orders)})
    else ${target.displayName} end`
  const entries = await db
    .select({ id: auditLog.id, action: auditLog.action, detail: auditLog.detail, at: auditLog.at, by: by.displayName, target: named, targetEmail: target.email })
    .from(auditLog)
    .innerJoin(by, and(eq(by.sandboxId, auditLog.sandboxId), eq(by.id, auditLog.actorId)))
    .leftJoin(target, and(eq(target.sandboxId, auditLog.sandboxId), eq(target.id, auditLog.targetId), eq(auditLog.targetType, 'user')))
    .where(mine)
    .orderBy(desc(auditLog.at), asc(auditLog.id))
    .limit(auditToAPage)
    .offset(((wanted.data.page ?? 1) - 1) * auditToAPage)
  return { entries: entries.map((entry) => (entry.action === 'category_deleted' ? { ...entry, target: entry.detail, detail: null } : entry)), held }
}
