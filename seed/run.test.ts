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
    expect(counts).toEqual({ sandboxes: 1, users: 8, shops: 6, categories: 8, products: 51, product_images: 51, addresses: 2, wallet_entries: 2, vouchers: 5, checkouts: 29, orders: 29, order_items: 49, order_events: 105, reviews: 43, audit_log: 4 })
    const written = await everyRow()
    expect(written.products).toHaveLength(51)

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
    expect(counts).toMatchObject({ shops: 6, categories: 8, products: 50, product_images: 50 })
    expect((await slugs()).map((row) => row.slug)).not.toContain(gone.slug)
  })

  test('hands the codes to a sandbox that was alive before they were seeded, and to none that has codes of its own or has ended', async () => {
    const { db } = database
    await writeTemplate(database.url)
    const made = await db.execute<{ id: string }>(sql`insert into sandboxes (expires_at) values (now() + interval '1 hour'), (now() + interval '1 hour'), (now() - interval '1 second') returning id`)
    const [before, own, ended] = made.rows.map((row) => row.id)
    await db.execute(sql`insert into vouchers (sandbox_id, code, kind, value, starts_at, ends_at, usage_limit) values (${own}, 'RIENG', 'fixed', 1000, now(), now() + interval '1 day', 1)`)
    await writeTemplate(database.url)
    await writeTemplate(database.url)
    const held = await db.execute(sql`select sandbox_id, array_agg(code order by code) as codes from vouchers where sandbox_id in (${before}, ${own}, ${ended}) group by 1`)
    expect(held.rows).toEqual(expect.arrayContaining([{ sandbox_id: before, codes: ['GIAM20K', 'HETHAN', 'HETLUOT', 'MAY10', 'TET7'] }, { sandbox_id: own, codes: ['RIENG'] }]))
    expect(held.rows).toHaveLength(2)
    const same = await db.execute(sql`
      select count(*)::int as same from vouchers theirs join vouchers seeded using (id)
      where theirs.sandbox_id = ${before} and seeded.sandbox_id = ${template.sandboxes[0].id} and to_jsonb(theirs) - 'sandbox_id' = to_jsonb(seeded) - 'sandbox_id'`)
    expect(same.rows).toEqual([{ same: 5 }])
    const usable = await db.execute(sql`select code from vouchers where sandbox_id = ${before} and active and starts_at <= now() and now() < ends_at and used_count < usage_limit order by code`)
    expect(usable.rows).toEqual([{ code: 'GIAM20K' }, { code: 'MAY10' }, { code: 'TET7' }])
  })
})
