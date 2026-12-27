import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { sql } from 'drizzle-orm'
import { afterAll, beforeAll, describe, expect, test } from 'vitest'
import { template } from '../../seed/template.mjs'
import { emptyDatabase, noDatabase } from '../../src/server/db/testing'
import { prepare } from './production.mjs'

const script = fileURLToPath(new URL('./production.mjs', import.meta.url))
const unreachable = 'postgres://nobody@127.0.0.1:9/unreachable'

function recorder() {
  const lines = []
  return { lines, log: (line) => lines.push(line) }
}

test('stops before any step and names the variable when DATABASE_URL is missing', () => {
  const run = spawnSync(process.execPath, [script], { env: { PATH: process.env.PATH }, encoding: 'utf8' })
  expect(run.status).toBe(1)
  expect(run.stderr).toBe('build stopped: DATABASE_URL is not set\n')
  expect(run.stdout).toBe('')
})

test('names the cause when the database cannot be reached, not only the query that failed', () => {
  const run = spawnSync(process.execPath, [script], {
    env: { PATH: process.env.PATH, DATABASE_URL: unreachable },
    encoding: 'utf8',
  })
  expect(run.status).toBe(1)
  expect(run.stderr).toMatch(/^build stopped: Failed query: CREATE SCHEMA IF NOT EXISTS "drizzle"$/m)
  expect(run.stderr).toMatch(/^because: connect ECONNREFUSED 127\.0\.0\.1:9$/m)
  expect(run.stdout).toBe('')
})

test('stops at the first error: no template is written when the migrations cannot run', async () => {
  const { lines, log } = recorder()
  await expect(prepare({ DATABASE_URL: unreachable }, { log })).rejects.toThrow()
  expect(lines).toEqual([])
})

describe.skipIf(noDatabase)('the production build against a database', () => {
  let database

  beforeAll(async () => {
    database = await emptyDatabase()
  })

  afterAll(async () => {
    await database?.close()
  })

  test('refuses an empty template before it touches the database', async () => {
    const { lines, log } = recorder()
    const empty = { ...template, products: [] }
    await expect(prepare({ DATABASE_URL: database.url }, { data: empty, log })).rejects.toThrow(
      'the template has no rows in products',
    )
    expect(lines).toEqual([])
    const tables = await database.db.execute(sql`select to_regclass('products') as found`)
    expect(tables.rows[0].found).toBeNull()
  })

  test('migrates and writes the template over the direct connection, from empty and again', async () => {
    const env = { DATABASE_URL: unreachable, DATABASE_URL_UNPOOLED: database.url }
    const { lines, log } = recorder()
    await prepare(env, { log })
    await prepare(env, { log })
    const written = 'template written: sandboxes 1, users 8, shops 6, categories 8, products 51, product_images 51, addresses 2, wallet_entries 2, vouchers 5, checkouts 29, orders 29, order_items 49, order_events 105, reviews 43, audit_log 4'
    expect(lines).toEqual(['migrations applied', written, 'migrations applied', written])
  })
})
