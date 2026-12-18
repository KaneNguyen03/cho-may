import { randomUUID } from 'node:crypto'
import { drizzle } from 'drizzle-orm/node-postgres'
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
  return {
    db,
    url: url.href,
    async close() {
      await db.$client.end()
      await onServer(`drop database ${name} with (force)`)
    },
  }
}
