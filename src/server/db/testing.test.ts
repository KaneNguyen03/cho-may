import { sql } from 'drizzle-orm'
import { Client } from 'pg'
import { expect, test } from 'vitest'
import { emptyDatabase, noDatabase } from './testing'

test.skipIf(noDatabase)('a database dropped under an idle pooled connection fails no run: the pool hears the error', { timeout: 60_000 }, async () => {
  const database = await emptyDatabase()
  const pool = database.db.$client
  const admin = new Client({ connectionString: process.env.DATABASE_URL })
  await admin.connect()
  try {
    await database.db.execute(sql`select 1`)
    expect(pool.idleCount).toBe(1)
    const removed = new Promise((resolve) => pool.once('remove', resolve))
    await admin.query(`drop database ${new URL(database.url).pathname.slice(1)} with (force)`)
    await removed
    expect(pool.totalCount).toBe(0)
    expect(pool.listenerCount('error')).toBe(1)
  } finally {
    await admin.end()
    await pool.end()
  }
})
