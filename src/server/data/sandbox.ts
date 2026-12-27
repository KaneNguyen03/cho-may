import { and, eq, getTableColumns, gt, lt, lte, not, sql } from 'drizzle-orm'
import type { NodePgQueryResultHKT } from 'drizzle-orm/node-postgres'
import type { PgDatabase } from 'drizzle-orm/pg-core'
import { templateId } from '../../../seed/template.mjs'
import { getDb } from '../db/client'
import type * as schema from '../db/schema'
import { addresses, auditLog, categories, checkouts, orderEvents, orderItems, orders, productImages, products, rateLimits, reviews, sandboxes, shops, users, vouchers, walletEntries } from '../db/schema'
import { addressKey, longestWindowSeconds, sandboxHours, sandboxesAlive, sandboxesAlivePerAddress, withinLimit } from './limits'

type Database = PgDatabase<NodePgQueryResultHKT, typeof schema>

const copied = [users, shops, categories, products, productImages, addresses, walletEntries, vouchers, checkouts, orders, orderItems, orderEvents, reviews, auditLog]
const moments = (table: (typeof copied)[number]) =>
  Object.values(getTableColumns(table)).filter((column) => column.columnType === 'PgTimestamp')

export const stillOpen = (sandboxId: string) => sql`exists (
  select 1 from ${sandboxes}
  where ${sandboxes.id} = ${sandboxId} and (${sandboxes.isTemplate} or ${sandboxes.expiresAt} > now())
)`

/**
 * Holds for a row a sandbox wrote itself. A row it was handed at its making carries the id it has in the template, so the history every sandbox starts with
 * takes none of the places a bound counts.
 */
export const writtenHere = (table: typeof checkouts | typeof reviews | typeof auditLog) => sql`${table.id} not in (select seeded.id from ${table} seeded where seeded.sandbox_id = ${templateId})`

export async function removeExpired(db: Database = getDb()) {
  const expired = and(not(sandboxes.isTemplate), lte(sandboxes.expiresAt, sql`now()`))
  const gone = await db.delete(sandboxes).where(expired).returning({ id: sandboxes.id })
  const over = lt(rateLimits.windowStart, sql`now() - make_interval(secs => ${longestWindowSeconds})`)
  const counters = await db.delete(rateLimits).where(over).returning({ key: rateLimits.key })
  return { sandboxes: gone.length, counters: counters.length }
}

function copy(table: (typeof copied)[number], from: string, to: string, secondsLater: number) {
  const columns = Object.values(getTableColumns(table))
  const later = new Set(moments(table).map((column) => column.name))
  const names = sql.join(
    columns.map((column) => sql.identifier(column.name)),
    sql`, `,
  )
  const values = sql.join(
    columns.map((column) => {
      if (column.name === table.sandboxId.name) return sql`${to}::uuid`
      const stored = sql.identifier(column.name)
      return later.has(column.name) ? sql`${stored} + make_interval(secs => ${secondsLater})` : stored
    }),
    sql`, `,
  )
  return sql`insert into ${table} (${names}) select ${values} from ${table} where ${table.sandboxId} = ${from}`
}

async function secondsSinceTheTemplate(db: Database, template: string) {
  const newest = copied.flatMap((table) =>
    moments(table)
      .filter((column) => column.name === 'created_at')
      .map((column) => sql`(select max(${column}) from ${table} where ${table.sandboxId} = ${template})`),
  )
  const since = await db.execute<{ seconds: string | null }>(
    sql`select extract(epoch from now() - greatest(${sql.join(newest, sql`, `)})) as seconds`,
  )
  return Number(since.rows[0].seconds ?? 0)
}

export class Refusal<Why extends string> extends Error {
  constructor(readonly why: Why) {
    super(why)
  }
}

/** Runs the work in one transaction. A Refusal thrown inside undoes all of it and becomes the answer. */
export async function unlessRefused<Done, Why extends string>(db: Database, work: (tx: Database) => Promise<Done>) {
  try {
    return await db.transaction(work)
  } catch (error) {
    if (error instanceof Refusal) return { refused: error.why as Why }
    throw error
  }
}

export async function createSandbox(address: string, db: Database = getDb()) {
  const ipHash = addressKey(address)
  const alive = and(not(sandboxes.isTemplate), gt(sandboxes.expiresAt, sql`now()`))
  return unlessRefused<{ id: string; expiresAt: Date | null }, 'address' | 'hour' | 'full'>(db, async (tx) => {
    const found = await tx.execute<{ id: string }>(
      sql`select ${sandboxes.id} from ${sandboxes} where ${sandboxes.isTemplate} for update`,
    )
    const template = found.rows[0]?.id
    if (!template) throw new Error('the template is not in the database')
    await removeExpired(tx)
    if ((await tx.$count(sandboxes, alive)) >= sandboxesAlive) throw new Refusal('full')
    if ((await tx.$count(sandboxes, and(alive, eq(sandboxes.ipHash, ipHash)))) >= sandboxesAlivePerAddress) throw new Refusal('address')
    if (!(await withinLimit(tx, 'sandboxPerAddress', ipHash))) throw new Refusal('address')
    if (!(await withinLimit(tx, 'sandboxOverall', 'everyone'))) throw new Refusal('hour')
    const [made] = await tx
      .insert(sandboxes)
      .values({ ipHash, expiresAt: sql`now() + make_interval(hours => ${sandboxHours})` })
      .returning({ id: sandboxes.id, expiresAt: sandboxes.expiresAt })
    const secondsLater = await secondsSinceTheTemplate(tx, template)
    for (const table of copied) await tx.execute(copy(table, template, made.id, secondsLater))
    return made
  })
}
