import { randomUUID } from 'node:crypto'
import { readdirSync } from 'node:fs'
import { sql } from 'drizzle-orm'
import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres'
import { Client } from 'pg'
import { template } from '../../../seed/template.mjs'
import { applyMigrations } from './migrate.mjs'
import * as schema from './schema'

export const noDatabase = !process.env.DATABASE_URL

async function onServer(statement: string) {
  const client = new Client({ connectionString: process.env.DATABASE_URL })
  await client.connect()
  try {
    await client.query(statement)
  } finally {
    await client.end()
  }
}

function cutOffWhenItsDatabaseIsDropped() {}

export async function migratedDatabase() {
  const database = await emptyDatabase()
  await applyMigrations(database.url)
  return database
}

export async function emptyDatabase() {
  const name = `test_${randomUUID().replaceAll('-', '')}`
  await onServer(`create database ${name}`)
  const url = new URL(process.env.DATABASE_URL ?? '')
  url.pathname = `/${name}`
  const db = drizzle({ connection: url.href, schema })
  db.$client.on('error', cutOffWhenItsDatabaseIsDropped)
  return {
    db,
    url: url.href,
    async close() {
      await db.$client.end()
      await onServer(`drop database ${name} with (force)`)
    },
  }
}

export function rowsIn(answer: unknown): unknown[] {
  if (Array.isArray(answer)) return answer
  if (answer === null || answer === undefined) return []
  return typeof answer === 'object' ? Object.values(answer).flatMap(rowsIn) : [answer]
}

export const strangersMark = ' xxkhac'
const onlyEverAdded = 'audit_log'

export function withoutTheMark(answer: unknown): unknown {
  return JSON.parse(JSON.stringify(answer ?? null).replaceAll(strangersMark, ''))
}

export async function asAnotherSandbox(db: NodePgDatabase<typeof schema>, stranger: string, read: (sandboxId: string) => Promise<unknown>) {
  const texts = await db.execute<{ held: string; named: string }>(sql`
    select worded.table_name as held, worded.column_name as named
    from information_schema.columns worded
    join information_schema.columns scoped using (table_schema, table_name)
    where worded.table_schema = 'public' and worded.data_type = 'text' and scoped.column_name = 'sandbox_id' and worded.table_name <> ${onlyEverAdded}`)
  for (const [held, columns] of Object.entries(Object.groupBy(texts.rows, (row) => row.held))) {
    const marked = (columns ?? []).map(({ named }) => sql`${sql.identifier(named)} = ${sql.identifier(named)} || ${strangersMark}`)
    await db.execute(sql`update ${sql.identifier(held)} set ${sql.join(marked, sql`, `)} where sandbox_id = ${stranger}`)
  }
  return read(stranger)
}

function functionsIn(value: unknown, name: string): string[] {
  if (typeof value === 'function') return [name]
  const plain = value !== null && typeof value === 'object' && Object.getPrototypeOf(value) === Object.prototype
  return plain ? Object.entries(value).flatMap(([key, inner]) => functionsIn(inner, `${name}.${key}`)) : []
}

export async function everyFunctionIn(folder: URL) {
  const scripts = readdirSync(folder, { recursive: true, encoding: 'utf8' }).filter((file) => /(?<!\.test)\.[cm]?[jt]sx?$/.test(file))
  const found = scripts.map(async (file) => functionsIn({ ...(await import(new URL(file, folder).href)) }, file.replace(/\.\w+$/, '')))
  return (await Promise.all(found)).flat().toSorted()
}

/**
 * Runs the calls at the same moment for certain: each is held inside its transaction, at its first insert into `written`, or behind a row another of them has locked,
 * until all of them wait; only then are they let go. Calls that are merely started together run one after the other often enough to hide a missing lock.
 */
export async function heldUntilAllWait<Answer>(url: string, calls: (() => Promise<Answer>)[], written: string) {
  const gate = new Client({ connectionString: url })
  await gate.connect()
  try {
    await gate.query('create function wait_at_the_gate() returns trigger language plpgsql as $$ begin perform pg_advisory_xact_lock_shared(19); return new; end $$')
    await gate.query(`create trigger held_at_the_gate before insert on ${written} for each row execute function wait_at_the_gate()`)
    await gate.query('select pg_advisory_lock(19)')
    const answers = Promise.allSettled(calls.map((call) => call()))
    for (let asked = 0; asked < 400; asked++) {
      const waiting = await gate.query("select 1 from pg_stat_activity where datname = current_database() and wait_event_type = 'Lock'")
      if (waiting.rowCount === calls.length) break
      await new Promise((resolve) => setTimeout(resolve, 25))
    }
    await gate.query('select pg_advisory_unlock(19)')
    return (await answers).map((answer) => (answer.status === 'fulfilled' ? answer.value : { failed: String(answer.reason.cause ?? answer.reason) }))
  } finally {
    await gate.query(`drop trigger held_at_the_gate on ${written}`)
    await gate.query('drop function wait_at_the_gate()')
    await gate.end()
  }
}

/** Every product whose `rating_sum`, `rating_count` or `sold_count` is not what its rows add up to: its visible ratings, and the units of its delivered orders. None, in every sandbox and in the template. */
export function figuresThatDisagree(db: NodePgDatabase<typeof schema>) {
  return db.execute(sql`
    select p.sandbox_id, p.slug, p.rating_sum, p.rating_count, p.sold_count, rated.sum, rated.held, sold.units from products p
    cross join lateral (
      select coalesce(sum(r.rating), 0)::int as sum, count(*)::int as held from reviews r
      where r.sandbox_id = p.sandbox_id and r.product_id = p.id and r.status = 'visible') rated
    cross join lateral (
      select coalesce(sum(i.quantity), 0)::int as units from order_items i join orders o on o.sandbox_id = i.sandbox_id and o.id = i.order_id
      where i.sandbox_id = p.sandbox_id and i.product_id = p.id and o.status = 'delivered') sold
    where p.rating_sum <> rated.sum or p.rating_count <> rated.held or p.sold_count <> sold.units`)
}

/** The template as it was before a new sandbox started with a history: no order and no rating. For the tests that count every order of a database. */
export const templateWithoutHistory = { ...template, checkouts: [], orders: [], order_items: [], order_events: [], reviews: [] }
