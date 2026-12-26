import { randomUUID } from 'node:crypto'
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { generateDrizzleJson, generateMigration } from 'drizzle-kit/api'
import { and, eq, sql } from 'drizzle-orm'
import { migrate } from 'drizzle-orm/node-postgres/migrator'
import { applyMigrations } from './migrate.mjs'
import { afterAll, beforeAll, describe, expect, test } from 'vitest'
import * as schema from './schema'
import { emptyDatabase, migratedDatabase, noDatabase } from './testing'

const { categories, productImages, products, sandboxes, shops, users } = schema
const tomorrow = () => new Date(Date.now() + 86_400_000)
const refusedBy = (constraint: string) => ({ cause: { constraint } })

const structure = sql`
  select 'column' as kind, table_name || '.' || column_name as name,
    concat_ws(' ', udt_name, is_nullable, column_default) as definition
  from information_schema.columns where table_schema = 'public'
  union all
  select 'constraint', conrelid::regclass || '.' || conname, pg_get_constraintdef(oid)
  from pg_constraint where connamespace = 'public'::regnamespace
  union all
  select 'index', indexname, indexdef from pg_indexes where schemaname = 'public'
  union all
  select 'enum', typname, string_agg(enumlabel, ', ' order by enumsortorder)
  from pg_enum join pg_type on pg_type.oid = enumtypid group by typname
  order by 1, 2`

describe.skipIf(noDatabase)('the catalogue tables, migrated into an empty database', () => {
  let database: Awaited<ReturnType<typeof migratedDatabase>>
  let here: Awaited<ReturnType<typeof sandboxWithShop>>
  let there: Awaited<ReturnType<typeof sandboxWithShop>>

  async function sandboxWithShop() {
    const { db } = database
    const [{ id: sandboxId }] = await db.insert(sandboxes).values({ expiresAt: tomorrow() }).returning()
    const seller = { sandboxId, email: 'seller@example.com', displayName: 'Seller', role: 'seller' as const }
    const [owner] = await db.insert(users).values(seller).returning()
    const shop = { sandboxId, ownerId: owner.id, name: 'Shop', slug: 'shop', description: '', province: 'Hà Nội' }
    const [{ id: shopId }] = await db.insert(shops).values(shop).returning()
    const category = { sandboxId, slug: 'things', nameVi: 'Đồ', nameEn: 'Things', position: 0 }
    const [{ id: categoryId }] = await db.insert(categories).values(category).returning()
    return { sandboxId, shopId, categoryId }
  }

  function product(place: typeof here, changes: Partial<typeof products.$inferInsert> = {}) {
    return { ...place, slug: randomUUID(), title: 'Thing', titleFolded: 'thing', description: '', priceVnd: 100_000, stock: 1, ...changes }
  }

  beforeAll(async () => {
    database = await migratedDatabase()
    here = await sandboxWithShop()
    there = await sandboxWithShop()
  })

  afterAll(async () => {
    await database?.close()
  })

  test('match the schema: a database built from the schema alone has the same structure', async () => {
    const built = await emptyDatabase()
    try {
      for (const statement of await generateMigration(generateDrizzleJson({}), generateDrizzleJson(schema)))
        await built.db.execute(statement)
      const fromSchema = await built.db.execute(structure)
      const fromMigrations = await database.db.execute(structure)
      expect(fromSchema.rows).toContainEqual(expect.objectContaining({ kind: 'constraint', name: 'products.products_shop' }))
      expect(fromMigrations.rows).toEqual(fromSchema.rows)
    } finally {
      await built.close()
    }
  })

  test('the migrations after the first keep the rows a live database already has', async () => {
    const live = await emptyDatabase()
    const firstOnly = mkdtempSync(join(tmpdir(), 'first-migration-'))
    try {
      cpSync(fileURLToPath(new URL('./migrations', import.meta.url)), firstOnly, { recursive: true })
      const journal = JSON.parse(readFileSync(join(firstOnly, 'meta/_journal.json'), 'utf8'))
      writeFileSync(join(firstOnly, 'meta/_journal.json'), JSON.stringify({ ...journal, entries: journal.entries.slice(0, 1) }))
      await migrate(live.db, { migrationsFolder: firstOnly })
      await live.db.execute(sql`
        with place as (insert into sandboxes (expires_at) values (now() + interval '1 day') returning id),
        owner as (
          insert into users (sandbox_id, email, display_name, role)
          select id, 'seller@example.com', 'Seller', 'seller' from place returning sandbox_id, id),
        shop as (
          insert into shops (sandbox_id, owner_id, name, slug, description, province)
          select sandbox_id, id, 'Shop', 'shop', 'Đồ đan lát', 'Hà Nội' from owner returning sandbox_id, id),
        category as (
          insert into categories (sandbox_id, slug, name_vi, name_en, position)
          select id, 'things', 'Đồ', 'Things', 0 from place returning id)
        insert into products (sandbox_id, shop_id, category_id, slug, title, description, price_vnd, stock)
        select shop.sandbox_id, shop.id, category.id, 'non-la', 'Nón lá', '', 100000, 1 from shop, category`)
      await applyMigrations(live.url)
      const kept = await live.db.execute(sql`
        select title, title_folded, shops.description, shops.description_en, strict_word_similarity('non la', 'non la co') as alike
        from products join shops on shops.id = shop_id`)
      expect(kept.rows).toEqual([{ title: 'Nón lá', title_folded: '', description: 'Đồ đan lát', description_en: null, alike: 1 }])
      const unfolded = live.db.execute(sql`
        insert into products (sandbox_id, shop_id, category_id, slug, title, description, price_vnd, stock)
        select sandbox_id, shop_id, category_id, 'gom', 'Gốm', '', 100000, 1 from products`)
      await expect(unfolded).rejects.toMatchObject({ cause: { column: 'title_folded' } })
    } finally {
      rmSync(firstOnly, { recursive: true, force: true })
      await live.close()
    }
  })

  test('accept a product in its own sandbox with a deal price below its price', async () => {
    await database.db.insert(products).values(product(here, { dealPriceVnd: 99_999, stock: 0 }))
  })

  test.each([
    ['negative stock', { stock: -1 }, 'products_stock_not_negative'],
    ['a deal price equal to the price', { dealPriceVnd: 100_000 }, 'products_deal_below_price'],
    ['a deal price above the price', { dealPriceVnd: 100_001 }, 'products_deal_below_price'],
    ['a deal price of zero', { dealPriceVnd: 0 }, 'products_deal_below_price'],
    ['a price of zero', { priceVnd: 0 }, 'products_price_positive'],
  ])('refuse %s', async (_, changes, constraint) => {
    await expect(database.db.insert(products).values(product(here, changes))).rejects.toMatchObject(refusedBy(constraint))
  })

  test.each([
    ['shop', () => ({ shopId: there.shopId }), 'products_shop'],
    ['category', () => ({ categoryId: there.categoryId }), 'products_category'],
  ])('refuse a product that points at a %s in another sandbox', async (_, changes, constraint) => {
    await expect(database.db.insert(products).values(product(here, changes()))).rejects.toMatchObject(refusedBy(constraint))
  })

  test('refuse a second template, and a sandbox that is not the template and never expires', async () => {
    const { db } = database
    await db.insert(sandboxes).values({ isTemplate: true })
    await expect(db.insert(sandboxes).values({ isTemplate: true })).rejects.toMatchObject(refusedBy('sandboxes_one_template'))
    await expect(db.insert(sandboxes).values({})).rejects.toMatchObject(refusedBy('sandboxes_only_the_template_never_expires'))
  })

  test('refuse to delete a shop that products still point at', async () => {
    const { db } = database
    await db.insert(products).values(product(there))
    const theShop = and(eq(shops.sandboxId, there.sandboxId), eq(shops.id, there.shopId))
    await expect(db.delete(shops).where(theShop)).rejects.toMatchObject(refusedBy('products_shop'))
  })

  test('remove everything in a sandbox when it is deleted, and nothing outside it', async () => {
    const { db } = database
    const gone = await sandboxWithShop()
    const [{ id: productId }] = await db.insert(products).values(product(gone)).returning()
    const image = { productId, position: 0, kind: 'library' as const, path: 'a.jpg', width: 600, height: 600, alt: '' }
    await db.insert(productImages).values({ sandboxId: gone.sandboxId, ...image })
    const kept = await db.$count(products, eq(products.sandboxId, there.sandboxId))

    await db.delete(sandboxes).where(eq(sandboxes.id, gone.sandboxId))

    for (const table of [users, shops, categories, products, productImages])
      expect(await db.$count(table, eq(table.sandboxId, gone.sandboxId))).toBe(0)
    expect(await db.$count(products, eq(products.sandboxId, there.sandboxId))).toBe(kept)
  })
})
