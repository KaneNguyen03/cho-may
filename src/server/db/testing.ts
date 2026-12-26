import { randomUUID } from 'node:crypto'
import { eq, sql } from 'drizzle-orm'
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
  db.$client.on('connect', (client) => void client.on('error', cutOffWhenItsDatabaseIsDropped))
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

export async function asAnotherSandbox(db: NodePgDatabase<typeof schema>, read: (sandboxId: string) => Promise<unknown>) {
  const [stranger] = await db
    .insert(schema.sandboxes)
    .values({ expiresAt: sql`now() + interval '1 hour'` })
    .returning({ id: schema.sandboxes.id })
  try {
    return rowsIn(await read(stranger.id))
  } finally {
    await db.delete(schema.sandboxes).where(eq(schema.sandboxes.id, stranger.id))
  }
}
