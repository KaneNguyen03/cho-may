import { and, asc, eq, sql } from 'drizzle-orm'
import type { NodePgQueryResultHKT } from 'drizzle-orm/node-postgres'
import type { PgDatabase } from 'drizzle-orm/pg-core'
import { z } from 'zod'
import { mostVnd } from '../../domain/money'
import { refusalOf } from '../../domain/voucher'
import { getDb } from '../db/client'
import type * as schema from '../db/schema'
import { voucherRedemptions, vouchers } from '../db/schema'
import { shopping } from './cart'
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
    select 1 from ${voucherRedemptions}
    where ${voucherRedemptions.sandboxId} = ${vouchers.sandboxId} and ${voucherRedemptions.voucherId} = ${vouchers.id} and ${voucherRedemptions.userId} = ${actor.userId})`,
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
