import { and, asc, desc, eq, sql } from 'drizzle-orm'
import type { NodePgQueryResultHKT } from 'drizzle-orm/node-postgres'
import type { PgDatabase } from 'drizzle-orm/pg-core'
import { z } from 'zod'
import { mostVnd } from '../../domain/money'
import { faultOf, isADay, refusalOf } from '../../domain/voucher'
import { getDb } from '../db/client'
import type * as schema from '../db/schema'
import { sandboxes, voucherRedemptions, vouchers } from '../db/schema'
import { administering, record } from './audit'
import { shopping } from './cart'
import { vouchersPerSandbox, withinLimit } from './limits'
import { Refusal, unlessRefused } from './sandbox'
import { fieldsOf } from './shops'
import type { Actor } from './users'

type Database = PgDatabase<NodePgQueryResultHKT, typeof schema>

/** A code as a stranger may type it: cut to a length, trimmed, read without regard to case, and only ever 3 to 20 plain letters and digits. */
export const codeOf = z.string().max(40).trim().toUpperCase().regex(/^[A-Z0-9]{3,20}$/)

const held = (actor: Actor) => ({
  id: vouchers.id,
  code: vouchers.code,
  kind: vouchers.kind,
  value: vouchers.value,
  maxDiscountVnd: vouchers.maxDiscountVnd,
  minSpendVnd: vouchers.minSpendVnd,
  startsAt: vouchers.startsAt,
  endsAt: vouchers.endsAt,
  usageLimit: vouchers.usageLimit,
  usedCount: vouchers.usedCount,
  active: vouchers.active,
  at: sql`now()`.mapWith(vouchers.startsAt),
  usedByBuyer: sql<boolean>`exists (
    select 1 from ${voucherRedemptions} used
    where used.sandbox_id = ${vouchers}.sandbox_id and used.voucher_id = ${vouchers}.id and used.user_id = ${actor.userId})`,
})

/**
 * The code of that name in the actor's own sandbox, with the database's clock and whether this buyer has used it, or nothing.
 * A code another sandbox holds is not found here, exactly as a code nobody holds. Inside a checkout the row is locked, so two buyers of the last use queue up.
 */
export async function voucherFor(db: Database, actor: Actor, code: string, locked: boolean) {
  const named = db.select(held(actor)).from(vouchers).where(and(eq(vouchers.sandboxId, actor.sandboxId), eq(vouchers.code, code)))
  const [found] = await (locked ? named.for('no key update', { of: vouchers }) : named)
  return found
}

/** The codes the actor could use now in their own sandbox, at most 50 by name: active, inside their dates, with a use left, not yet used by this buyer. */
export async function readVouchers(actor: Actor | undefined, db: Database = getDb()) {
  if (!actor) return { vouchers: [], refused: 'nobody' as const }
  if (actor.role === 'admin') return { vouchers: [], refused: 'role' as const }
  const all = await db
    .select(held(actor))
    .from(vouchers)
    .where(and(eq(vouchers.sandboxId, actor.sandboxId), eq(vouchers.active, true), shopping(actor)))
    .orderBy(asc(vouchers.code))
    .limit(50)
  const usable = all.filter((voucher) => refusalOf(voucher, { subtotalVnd: mostVnd, at: voucher.at, usedByBuyer: voucher.usedByBuyer }) === null)
  return { vouchers: usable.map(({ code, kind, value, maxDiscountVnd, minSpendVnd }) => ({ code, kind, value, maxDiscountVnd, minSpendVnd })) }
}

export type VoucherRefusal = 'invalid' | 'missing' | 'limit' | 'full' | 'taken' | 'state' | 'spent'
export type VoucherAnswer = { code?: string; refused?: VoucherRefusal; fields?: string[] }

const aDay = z.string().max(40).refine(isADay)
const startOfTheDayInVietnam = (day: string, daysLater = 0) => new Date(Date.parse(`${day}T00:00:00+07:00`) + daysLater * 86_400_000)
const changes = z.discriminatedUnion('do', [
  z.object({ do: z.literal('create'), code: codeOf, kind: z.enum(['percent', 'fixed']), value: z.number(), maxDiscountVnd: z.number().nullish(), minSpendVnd: z.number(), usageLimit: z.number(), starts: aDay, ends: aDay }),
  z.object({ do: z.literal('disable'), code: codeOf }),
])

/**
 * Every code of the actor's own sandbox, the newest first, with how often it was used and, for one that cannot be used now, the first reason why: switched off, not started, ended or used up;
 * how many more the sandbox may hold; and the day it is in Vietnam by the database's clock, for the form that makes one.
 * Anyone who is not an admin of that sandbox is answered "missing".
 */
export async function readAllVouchers(actor: Actor | undefined, db: Database = getDb()) {
  if (actor?.role !== 'admin') return { vouchers: [], room: 0, today: '', refused: 'missing' as const }
  const all = await db
    .select({ code: vouchers.code, kind: vouchers.kind, value: vouchers.value, maxDiscountVnd: vouchers.maxDiscountVnd, minSpendVnd: vouchers.minSpendVnd, startsAt: vouchers.startsAt, endsAt: vouchers.endsAt, usageLimit: vouchers.usageLimit, usedCount: vouchers.usedCount, active: vouchers.active, at: sql`now()`.mapWith(vouchers.startsAt) })
    .from(vouchers)
    .where(and(eq(vouchers.sandboxId, actor.sandboxId), administering(actor)))
    .orderBy(desc(vouchers.startsAt), asc(vouchers.code))
  const today = new Date((all[0]?.at ?? new Date()).getTime() + 7 * 3_600_000).toISOString().slice(0, 10)
  return { vouchers: all.map(({ at, ...voucher }) => ({ ...voucher, closed: refusalOf(voucher, { subtotalVnd: mostVnd, at, usedByBuyer: false }) })), room: Math.max(0, vouchersPerSandbox - all.length), today }
}

/**
 * The one way an admin changes the codes of their own sandbox: make one, or switch one off. A new code is held to the rules of src/domain: a percentage with an optional cap or a fixed amount,
 * a minimum spend, a number of uses, and a first and a last day, each a day that exists, from 2000 to 2099, and a whole day in Vietnam. Its name is 3 to 20 letters and digits, stored in capitals, and no two codes of a sandbox share one.
 * A sandbox holds a bounded number of codes, counted with the sandbox's own row held. Switching a code off takes the row a checkout takes, so a checkout that holds the code is finished first
 * and the next one is refused. The line of the audit log is written in the same transaction. To anyone who is not an admin of that sandbox every code is "missing".
 */
export async function changeVoucher(actor: Actor | undefined, typed: unknown, db: Database = getDb()): Promise<VoucherAnswer> {
  if (actor?.role !== 'admin') return { refused: 'missing' }
  const asked = changes.safeParse(typed)
  if (!asked.success) return { refused: 'invalid', fields: fieldsOf(asked.error) }
  const wanted = asked.data
  const made = wanted.do === 'create' && { kind: wanted.kind, value: wanted.value, maxDiscountVnd: wanted.maxDiscountVnd ?? null, minSpendVnd: wanted.minSpendVnd, usageLimit: wanted.usageLimit, startsAt: startOfTheDayInVietnam(wanted.starts), endsAt: startOfTheDayInVietnam(wanted.ends, 1) }
  const fault = made && faultOf(made)
  if (fault) return { refused: 'invalid', fields: [fault === 'dates' ? 'ends' : fault] }
  if (!(await withinLimit(db, 'admin', actor.sandboxId))) return { refused: 'limit' }
  const mine = eq(vouchers.sandboxId, actor.sandboxId)
  return unlessRefused<VoucherAnswer, VoucherRefusal>(db, async (tx) => {
    if (made) {
      await tx.execute(sql`select 1 from ${sandboxes} where ${sandboxes.id} = ${actor.sandboxId} for no key update`)
      if ((await tx.$count(vouchers, and(mine, administering(actor)))) >= vouchersPerSandbox) throw new Refusal('full')
      const [kept] = await tx.insert(vouchers).values({ sandboxId: actor.sandboxId, code: wanted.code, ...made }).onConflictDoNothing({ target: [vouchers.sandboxId, vouchers.code] }).returning({ id: vouchers.id })
      if (!kept) throw new Refusal('taken')
      await record(tx, actor, { action: 'voucher_created', targetType: 'voucher', targetId: kept.id })
      return { code: wanted.code }
    }
    await tx.execute(sql`select 1 from ${sandboxes} where ${sandboxes.id} = ${actor.sandboxId} for key share`)
    const [found] = await tx.select({ id: vouchers.id, active: vouchers.active }).from(vouchers).where(and(mine, eq(vouchers.code, wanted.code), administering(actor))).for('no key update')
    if (!found) throw new Refusal('missing')
    if (!found.active) throw new Refusal('state')
    await record(tx, actor, { action: 'voucher_disabled', targetType: 'voucher', targetId: found.id })
    await tx.update(vouchers).set({ active: false }).where(and(mine, eq(vouchers.id, found.id)))
    return { code: wanted.code }
  })
}
