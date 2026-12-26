import { and, asc, desc, eq } from 'drizzle-orm'
import type { NodePgQueryResultHKT } from 'drizzle-orm/node-postgres'
import type { PgDatabase } from 'drizzle-orm/pg-core'
import { getDb } from '../db/client'
import type * as schema from '../db/schema'
import { users, walletEntries } from '../db/schema'
import { shopping } from './cart'
import type { Actor } from './users'

type Database = PgDatabase<NodePgQueryResultHKT, typeof schema>

/** The actor's own demo wallet: what it holds now and every entry of its ledger, newest first. No real money is anywhere in it. */
export async function readWallet(actor: Actor | undefined, db: Database = getDb()) {
  if (!actor) return { entries: [], refused: 'nobody' as const }
  if (actor.role === 'admin') return { entries: [], refused: 'role' as const }
  const [holder] = await db
    .select({ balanceVnd: users.walletVnd })
    .from(users)
    .where(and(eq(users.sandboxId, actor.sandboxId), eq(users.id, actor.userId), shopping(actor)))
  if (!holder) return { entries: [], refused: 'nobody' as const }
  const entries = await db
    .select({
      amountVnd: walletEntries.amountVnd,
      reason: walletEntries.reason,
      checkoutId: walletEntries.checkoutId,
      orderId: walletEntries.orderId,
      at: walletEntries.createdAt,
    })
    .from(walletEntries)
    .where(and(eq(walletEntries.sandboxId, actor.sandboxId), eq(walletEntries.userId, actor.userId)))
    .orderBy(desc(walletEntries.createdAt), asc(walletEntries.id))
  return { balanceVnd: holder.balanceVnd, entries }
}
