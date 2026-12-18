import { fileURLToPath } from 'node:url'
import { drizzle } from 'drizzle-orm/node-postgres'
import { migrate } from 'drizzle-orm/node-postgres/migrator'
import { readEnv } from './env.mjs'

export async function applyMigrations(databaseUrl) {
  const db = drizzle(databaseUrl)
  try {
    await migrate(db, { migrationsFolder: fileURLToPath(new URL('./migrations', import.meta.url)) })
  } finally {
    await db.$client.end()
  }
}

if (import.meta.main) {
  await applyMigrations(readEnv().DATABASE_URL)
  console.log('migrations applied')
}
