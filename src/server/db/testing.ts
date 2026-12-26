import { randomUUID } from 'node:crypto'
import { readdirSync } from 'node:fs'
import { sql } from 'drizzle-orm'
import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres'
import { Client } from 'pg'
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

export function withoutTheMark(answer: unknown): unknown {
  return JSON.parse(JSON.stringify(answer ?? null).replaceAll(strangersMark, ''))
}

export async function asAnotherSandbox(db: NodePgDatabase<typeof schema>, stranger: string, read: (sandboxId: string) => Promise<unknown>) {
  const texts = await db.execute<{ held: string; named: string }>(sql`
    select worded.table_name as held, worded.column_name as named
    from information_schema.columns worded
    join information_schema.columns scoped using (table_schema, table_name)
    where worded.table_schema = 'public' and worded.data_type = 'text' and scoped.column_name = 'sandbox_id'`)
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
