import { sql } from 'drizzle-orm'
import { afterAll, beforeAll, describe, expect, test } from 'vitest'
import { migratedDatabase, noDatabase } from '../src/server/db/testing'
import { products } from './products.mjs'
import { writeTemplate } from './run.mjs'
import { template, templateOf } from './template.mjs'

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
    expect(counts).toEqual({ sandboxes: 1, users: 8, shops: 6, categories: 8, products: 48, product_images: 48, addresses: 2, wallet_entries: 2 })
    const written = await everyRow()
    expect(written.products).toHaveLength(48)

    expect(await writeTemplate(database.url)).toEqual(counts)
    expect(await everyRow()).toEqual(written)
  })

  test('brings a row that was changed back to what the template says, and leaves other sandboxes alone', async () => {
    const { db } = database
    const visitor = await db.execute(sql`insert into sandboxes (expires_at) values (now() + interval '1 day') returning id`)
    const theirs = sql`(${visitor.rows[0].id}, 'own', 'Riêng', 'Own', 0)`
    await db.execute(sql`insert into categories (sandbox_id, slug, name_vi, name_en, position) values ${theirs}`)
    await db.execute(sql`update products set stock = 0, title = 'changed'`)
    const counts = await writeTemplate(database.url)
    expect(counts.sandboxes).toBe(1)
    const { rows } = await db.execute(sql`select count(*)::int as changed from products where title = 'changed'`)
    expect(rows).toEqual([{ changed: 0 }])
    const kept = await db.execute(sql`select count(*)::int as sandboxes, (select count(*)::int from categories) as categories from sandboxes`)
    expect(kept.rows).toEqual([{ sandboxes: 2, categories: 9 }])
  })

  test('writes the same rows whatever the order of the data, and removes a row the data no longer holds', async () => {
    const slugs = async () => (await database.db.execute(sql`select id, slug from products order by id`)).rows
    await writeTemplate(database.url)
    const written = await slugs()

    await writeTemplate(database.url, templateOf(products.toReversed()))
    expect(await slugs()).toEqual(written)

    const [gone, ...rest] = products
    const counts = await writeTemplate(database.url, templateOf(rest))
    expect(counts).toMatchObject({ shops: 6, categories: 8, products: 47, product_images: 47 })
    expect((await slugs()).map((row) => row.slug)).not.toContain(gone.slug)
  })
})
