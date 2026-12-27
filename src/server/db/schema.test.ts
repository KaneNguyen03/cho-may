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
  from pg_constraint where connamespace = 'public'::regnamespace and contype <> 't'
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

  test('the rules a migration writes by hand, which the schema cannot say, are these triggers: three checked when a transaction commits, seven at once', async () => {
    const written = await database.db.execute(sql`
      select tgrelid::regclass::text || '.' || tgname as name, tgdeferrable as at_commit, proname::text as runs
      from pg_trigger join pg_proc on pg_proc.oid = tgfoid where not tgisinternal order by 1`)
    expect(written.rows).toEqual([
      { name: 'audit_log.audit_log_only_added', at_commit: false, runs: 'audit_row_stays_as_written' },
      { name: 'checkouts.checkouts_stay_as_placed', at_commit: false, runs: 'what_was_ordered_stays' },
      { name: 'order_items.order_items_stay_as_placed', at_commit: false, runs: 'what_was_ordered_stays' },
      { name: 'orders.orders_add_up', at_commit: true, runs: 'order_adds_up' },
      { name: 'orders.orders_stay_as_placed', at_commit: false, runs: 'what_was_ordered_stays' },
      { name: 'uploads.uploads_queue_their_file', at_commit: false, runs: 'file_of_a_removed_upload_is_queued' },
      { name: 'users.users_wallet_is_its_entries', at_commit: true, runs: 'wallet_is_the_sum_of_its_entries' },
      { name: 'wallet_entries.wallet_entries_add_up_to_the_wallet', at_commit: true, runs: 'wallet_is_the_sum_of_its_entries' },
      { name: 'wallet_entries.wallet_entries_only_added', at_commit: false, runs: 'wallet_entry_stays_as_written' },
    ])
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

  test('the migration that adds the codes gives a live wallet that held more than its ledger the entry it lacked, leaves a wallet that adds up alone, and the wallet can then be paid from', async () => {
    const live = await emptyDatabase()
    const before = mkdtempSync(join(tmpdir(), 'before-the-codes-'))
    try {
      cpSync(fileURLToPath(new URL('./migrations', import.meta.url)), before, { recursive: true })
      const journal = JSON.parse(readFileSync(join(before, 'meta/_journal.json'), 'utf8'))
      expect(journal.entries[6].tag).toBe('0006_vouchers')
      writeFileSync(join(before, 'meta/_journal.json'), JSON.stringify({ ...journal, entries: journal.entries.slice(0, 6) }))
      await migrate(live.db, { migrationsFolder: before })
      await live.db.execute(sql`
        with place as (insert into sandboxes (expires_at) values (now() + interval '1 day') returning id),
        people as (
          insert into users (sandbox_id, email, display_name, role, wallet_vnd)
          select id, name || '@example.com', name, 'buyer', held from place, (values ('copied-without-its-entry', 2000000), ('adds-up', 500), ('part', 900), ('empty', 0)) as each (name, held)
          returning sandbox_id, id, display_name)
        insert into wallet_entries (sandbox_id, user_id, amount_vnd, reason)
        select sandbox_id, id, 500, 'seed' from people where display_name in ('adds-up', 'part')`)
      await applyMigrations(live.url)
      const ledger = sql`select display_name as who, wallet_vnd as holds, array(select amount_vnd from wallet_entries e where e.sandbox_id = u.sandbox_id and e.user_id = u.id order by amount_vnd) as entries from users u order by 1`
      expect((await live.db.execute(ledger)).rows).toEqual([
        { who: 'adds-up', holds: 500, entries: [500] },
        { who: 'copied-without-its-entry', holds: 2_000_000, entries: [2_000_000] },
        { who: 'empty', holds: 0, entries: [] },
        { who: 'part', holds: 900, entries: [400, 500] },
      ])
      await expect(live.db.execute(sql`update users set wallet_vnd = wallet_vnd - 1 where display_name = 'part'`)).rejects.toMatchObject(refusedBy('users_wallet_is_its_entries'))
      expect((await live.db.execute(sql`select count(*)::int as held from checkouts where voucher_id is not null`)).rows).toEqual([{ held: 0 }])
    } finally {
      rmSync(before, { recursive: true, force: true })
      await live.close()
    }
  })

  test('the migration that adds the ratings sets the figures of every product a live database holds to nothing, because no row stands behind them yet; from then on the seed may rewrite an order of the template, and a visitor\'s order still never changes', async () => {
    const live = await emptyDatabase()
    const before = mkdtempSync(join(tmpdir(), 'before-the-ratings-'))
    try {
      cpSync(fileURLToPath(new URL('./migrations', import.meta.url)), before, { recursive: true })
      const journal = JSON.parse(readFileSync(join(before, 'meta/_journal.json'), 'utf8'))
      expect(journal.entries[10].tag).toBe('0010_reviews')
      writeFileSync(join(before, 'meta/_journal.json'), JSON.stringify({ ...journal, entries: journal.entries.slice(0, 10) }))
      await migrate(live.db, { migrationsFolder: before })
      await live.db.execute(sql`
        with place as (insert into sandboxes (is_template, expires_at) values (true, null), (false, now() + interval '1 day') returning id),
        owner as (insert into users (sandbox_id, email, display_name, role) select id, 'seller@example.com', 'Seller', 'seller' from place returning sandbox_id, id),
        shop as (insert into shops (sandbox_id, owner_id, name, slug, description, province) select sandbox_id, id, 'Shop', 'shop', '', 'Huế' from owner returning sandbox_id, id),
        category as (insert into categories (sandbox_id, slug, name_vi, name_en, position) select id, 'things', 'Đồ', 'Things', 0 from place returning sandbox_id, id),
        product as (
          insert into products (sandbox_id, shop_id, category_id, slug, title, title_folded, description, price_vnd, stock, rating_sum, rating_count, sold_count)
          select shop.sandbox_id, shop.id, category.id, 'non-la', 'Nón lá', 'non la', '', 100000, 1, 14, 3, 11 from shop join category using (sandbox_id) returning sandbox_id, id),
        paid as (
          insert into checkouts (sandbox_id, buyer_id, idempotency_key, payment_method, subtotal_vnd, discount_vnd, shipping_vnd, total_vnd)
          select sandbox_id, id, gen_random_uuid(), 'cod', 100000, 0, 0, 100000 from owner returning sandbox_id, id),
        placed as (
          insert into orders (sandbox_id, checkout_id, shop_id, payment_status, subtotal_vnd, discount_vnd, shipping_vnd, total_vnd, recipient, phone, address_line, province)
          select paid.sandbox_id, paid.id, shop.id, 'unpaid', 100000, 0, 0, 100000, 'Ai', '0123456789', '1 ngõ', 'Huế' from paid join shop using (sandbox_id) returning sandbox_id, id)
        insert into order_items (sandbox_id, order_id, product_id, title, unit_price_vnd, quantity, line_total_vnd)
        select placed.sandbox_id, placed.id, product.id, 'Nón lá', 100000, 1, 100000 from placed join product using (sandbox_id)`)
      await applyMigrations(live.url)
      expect((await live.db.execute(sql`select distinct rating_sum, rating_count, sold_count from products`)).rows).toEqual([{ rating_sum: 0, rating_count: 0, sold_count: 0 }])
      const repriced = (ofTheTemplate: boolean) => live.db.execute(sql`update orders set subtotal_vnd = 90000, total_vnd = 90000 where sandbox_id in (select id from sandboxes where is_template = ${ofTheTemplate})`)
      await expect(repriced(false)).rejects.toMatchObject(refusedBy('orders_stay_as_placed'))
      await repriced(true)
      expect((await live.db.execute(sql`select is_template, total_vnd from orders join sandboxes on sandboxes.id = sandbox_id order by 1`)).rows).toEqual([{ is_template: false, total_vnd: 100_000 }, { is_template: true, total_vnd: 90_000 }])
    } finally {
      rmSync(before, { recursive: true, force: true })
      await live.close()
    }
  })

  test('accept a product in its own sandbox with a deal price below its price', async () => {
    await database.db.insert(products).values(product(here, { dealPriceVnd: 99_999, stock: 0 }))
  })

  test.each([
    ['negative stock', { stock: -1 }, 'products_stock_not_negative'],
    ['a stock above the most a product may hold', { stock: 10_000 }, 'products_stock_within_its_bound'],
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

  test('refuse to rewrite a placed checkout by moving it into the template, where the seed alone may rewrite one', async () => {
    const { db } = database
    await db.insert(sandboxes).values({ isTemplate: true }).onConflictDoNothing()
    const [{ id: templateId }] = await db.select({ id: sandboxes.id }).from(sandboxes).where(eq(sandboxes.isTemplate, true))
    const [buyer] = await db.insert(users).values({ sandboxId: here.sandboxId, email: 'buyer@example.com', displayName: 'Buyer', role: 'buyer' }).returning()
    await db.insert(users).values({ ...buyer, sandboxId: templateId })
    const placed = sql`insert into checkouts (sandbox_id, buyer_id, idempotency_key, payment_method, subtotal_vnd, discount_vnd, shipping_vnd, total_vnd) values (${here.sandboxId}, ${buyer.id}, gen_random_uuid(), 'cod', 100, 0, 0, 100)`
    await db.execute(placed)
    const moved = db.execute(sql`update checkouts set sandbox_id = ${templateId}, subtotal_vnd = 1, total_vnd = 1 where sandbox_id = ${here.sandboxId}`)
    await expect(moved).rejects.toMatchObject(refusedBy('checkouts_stay_as_placed'))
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
