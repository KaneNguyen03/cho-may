import { sql } from 'drizzle-orm'
import { afterAll, beforeAll, describe, expect, test } from 'vitest'
import { migratedDatabase, noDatabase } from '../src/server/db/testing'
import { writeTemplate } from './run.mjs'
import { template } from './template.mjs'

describe.skipIf(noDatabase)('the template seed', () => {
  let database: Awaited<ReturnType<typeof migratedDatabase>>

  beforeAll(async () => {
    database = await migratedDatabase()
  })

  afterAll(async () => {
    await database?.close()
  })

  async function everyRow() {
    const tables = Object.keys(template).map(async (table) => {
      const found = await database.db.execute(sql`select * from ${sql.identifier(table)} order by id`)
      return [table, found.rows]
    })
    return Object.fromEntries(await Promise.all(tables))
  }

  test('writes the template into a migrated database, and writing it again changes nothing', async () => {
    const counts = await writeTemplate(database.url)
    expect(counts).toEqual({ sandboxes: 1, users: 5, shops: 3, categories: 8, products: 18, product_images: 18 })
    const written = await everyRow()
    expect(written.products).toHaveLength(18)

    expect(await writeTemplate(database.url)).toEqual(counts)
    expect(await everyRow()).toEqual(written)
  })

  test('brings a row that was changed back to what the template says, and leaves other sandboxes alone', async () => {
    const { db } = database
    await db.execute(sql`insert into sandboxes (expires_at) values (now() + interval '1 day')`)
    await db.execute(sql`update products set stock = 0, title = 'changed'`)
    const counts = await writeTemplate(database.url)
    expect(counts.sandboxes).toBe(1)
    const { rows } = await db.execute(sql`select count(*)::int as changed from products where title = 'changed'`)
    expect(rows).toEqual([{ changed: 0 }])
    const sandboxes = await db.execute(sql`select count(*)::int as all from sandboxes`)
    expect(sandboxes.rows).toEqual([{ all: 2 }])
  })
})
