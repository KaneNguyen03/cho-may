import { randomUUID } from 'node:crypto'
import { generateDrizzleJson, generateMigration } from 'drizzle-kit/api'
import { and, eq, sql } from 'drizzle-orm'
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
    return { ...place, slug: randomUUID(), title: 'Thing', description: '', priceVnd: 100_000, stock: 1, ...changes }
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
