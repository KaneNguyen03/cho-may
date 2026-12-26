import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { sql } from 'drizzle-orm'
import { Client } from 'pg'
import { expect, test } from 'vitest'
import { emptyDatabase, everyFunctionIn, noDatabase } from './testing'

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

test('a function is found in a script of any kind, in a folder, and inside an exported object, and never in a test file', async () => {
  const folder = mkdtempSync(join(tmpdir(), 'found-'))
  mkdirSync(join(folder, 'deep'))
  writeFileSync(join(folder, 'plain.ts'), 'export function read() {}\nexport const limit = 5\n')
  writeFileSync(join(folder, 'module.mjs'), 'export const reads = { one() {}, inner: { two: () => 1 }, count: 2 }\n')
  writeFileSync(join(folder, 'deep/view.tsx'), 'export const Shown = () => null\n')
  writeFileSync(join(folder, 'plain.test.ts'), 'export function notOfTheLayer() {}\n')
  try {
    const found = await everyFunctionIn(pathToFileURL(`${folder}/`))
    expect(found).toEqual(['deep/view.Shown', 'module.reads.inner.two', 'module.reads.one', 'plain.read'])
  } finally {
    rmSync(folder, { recursive: true })
  }
})
