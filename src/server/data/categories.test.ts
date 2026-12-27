import { sql, type SQL } from 'drizzle-orm'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test, vi } from 'vitest'
import { writeTemplate } from '../../../seed/run.mjs'
import { template, templateId } from '../../../seed/template.mjs'
import { heldUntilAllWait, migratedDatabase, noDatabase } from '../db/testing'
import { readAudit } from './audit'
import { readCatalog } from './catalog'
import { changeCategory, longestCategoryName, readCategories } from './categories'
import { adminActionsPerSandbox, categoriesPerSandbox, limits } from './limits'
import { createProduct } from './products'
import { createSandbox } from './sandbox'
import type { Actor } from './users'

const basket = { title: 'Giỏ cói đi chợ', description: 'Giỏ cói đan tay, quai da.', category: 'thu-cong', priceVnd: 180_000, stock: 5, photos: ['gio-may'] }
const seeded = template.categories.map((category) => category.slug)

describe.skipIf(noDatabase)('an admin and the categories of their sandbox, in a database that holds the template', { timeout: 120_000 }, () => {
  let database: Awaited<ReturnType<typeof migratedDatabase>>
  let visitors = 0
  const rows = async <Row>(query: SQL) => (await database.db.execute(query)).rows as Row[]
  const change = (actor: Actor | undefined, typed: unknown) => changeCategory(actor, typed, database.db)
  const inOrder = async (admin: Actor) => (await readCategories(admin, database.db)).categories.map((category) => category.slug)
  const lines = async (admin: Actor) => (await readAudit(admin, {}, database.db)).entries.map(({ action, target, detail }) => ({ action, target, detail }))
  const everyRowOf = (sandboxId: string) =>
    rows(sql`select 'c' as t, to_jsonb(c) as row from categories c where sandbox_id = ${sandboxId} union all select 'p', to_jsonb(p) from products p where sandbox_id = ${sandboxId}
      union all select 'a', to_jsonb(a) from audit_log a where sandbox_id = ${sandboxId} order by 1, 2`)
  const lockWaits = async (most: number) => {
    for (let asked = 0; asked < 400 && (await rows(sql`select 1 from pg_stat_activity where datname = current_database() and wait_event_type = 'Lock'`)).length < most; asked++) await new Promise((resolve) => setTimeout(resolve, 25))
  }

  async function market() {
    const made = await createSandbox(`198.51.${Math.floor(++visitors / 250)}.${visitors % 250}`, database.db)
    if ('refused' in made) throw new Error(`refused: ${made.refused}`)
    const who = (user: number, role: Actor['role'], shop?: number): Actor => ({ sandboxId: made.id, userId: template.users[user - 1].id, role, shopId: shop ? template.shops[shop - 1].id : null })
    return { sandboxId: made.id, buyer: who(1, 'buyer'), seller: who(2, 'seller', 1), admin: who(3, 'admin') }
  }
  async function added(admin: Actor, name = 'Đồ Tết') {
    const made = await change(admin, { do: 'create', name })
    if (!made.category) throw new Error(`no category: ${made.refused}`)
    return made.category
  }

  beforeAll(async () => {
    database = await migratedDatabase()
    await writeTemplate(database.url)
  }, 60_000)
  afterAll(() => database?.close())
  beforeEach(async () => {
    vi.stubEnv('IP_HASH_SECRET', 's'.repeat(40))
    await database.db.execute(sql`delete from rate_limits`)
    await database.db.execute(sql`delete from sandboxes where not is_template`)
  })
  afterEach(() => void vi.unstubAllEnvs())

  test('a category an admin creates is the last of the market, under an address made from its name that the template does not use, named as typed and tidied in both languages; a seller lists a product in it and the log names it', async () => {
    const { sandboxId, seller, admin } = await market()
    const made = await added(admin, '  Đồ\u0000   Tết\u202e ')
    expect(made).toMatch(/^do-tet-[a-z0-9]{5}$/)
    expect(seeded).not.toContain(made)
    const held = await readCategories(admin, database.db)
    expect(held.categories.at(-1)).toEqual({ slug: made, nameVi: 'Đồ Tết', nameEn: 'Đồ Tết', products: 0 })
    expect([held.categories.map((category) => category.slug), held.room]).toEqual([[...seeded, made], categoriesPerSandbox - seeded.length - 1])
    expect((await readCatalog(database.db, sandboxId)).categories.at(-1)).toEqual({ slug: made, nameVi: 'Đồ Tết', nameEn: 'Đồ Tết' })
    expect(await createProduct(seller, { ...basket, category: made }, database.db)).toHaveProperty('product')
    expect((await readCategories(admin, database.db)).categories.at(-1)).toMatchObject({ slug: made, products: 1 })
    expect((await lines(admin))[0]).toEqual({ action: 'category_created', target: 'Đồ Tết', detail: null })
    expect((await readCatalog(database.db, templateId)).categories.map((category) => category.slug)).toEqual(seeded)
  })

  test('a renamed category keeps its address and its products and has the new name in both languages; a name that is empty, too long or no text, a category that is none and a change that is none are refused by their field, and nothing is written', async () => {
    const { sandboxId, admin } = await market()
    expect(await change(admin, { do: 'rename', category: 'thu-cong', name: ' Đồ  thủ công ' })).toEqual({ category: 'thu-cong' })
    expect(await rows(sql`select slug, name_vi, name_en, position from categories where sandbox_id = ${sandboxId} and slug = 'thu-cong'`)).toEqual([{ slug: 'thu-cong', name_vi: 'Đồ thủ công', name_en: 'Đồ thủ công', position: seeded.indexOf('thu-cong') }])
    expect((await lines(admin))[0]).toEqual({ action: 'category_renamed', target: 'Đồ thủ công', detail: null })
    expect(await change(admin, { do: 'rename', category: 'thu-cong', name: 'đ'.repeat(longestCategoryName) })).toEqual({ category: 'thu-cong' })
    const before = await everyRowOf(sandboxId)
    for (const name of ['', '   ', 'đ'.repeat(longestCategoryName + 1), 7, null]) expect(await change(admin, { do: 'rename', category: 'thu-cong', name }), String(name)).toEqual({ refused: 'invalid', fields: ['name'] })
    expect(await change(admin, { do: 'create' })).toEqual({ refused: 'invalid', fields: ['name'] })
    for (const category of ['Thủ công', 'thu-cong; drop', '', 7]) expect(await change(admin, { do: 'delete', category }), String(category)).toEqual({ refused: 'invalid', fields: ['category'] })
    for (const typed of [{ do: 'burn', category: 'thu-cong' }, {}, null, 'delete']) expect(await change(admin, typed), JSON.stringify(typed)).toMatchObject({ refused: 'invalid' })
    expect(await change(admin, { do: 'rename', category: 'khong-co', name: 'Không có' })).toEqual({ refused: 'missing' })
    expect(await everyRowOf(sandboxId)).toEqual(before)
  })

  test('a category moves one place up or down by changing places with its neighbour, the first cannot go up nor the last down, and the places stay 0 to the last with none missing; two moves of one category at the same moment, each held until both wait, are both made, one after the other', async () => {
    const { sandboxId, admin } = await market()
    const [first, second, third, ...rest] = seeded
    expect(await change(admin, { do: 'down', category: first })).toEqual({ category: first })
    expect(await inOrder(admin)).toEqual([second, first, third, ...rest])
    expect(await change(admin, { do: 'up', category: first })).toEqual({ category: first })
    expect(await inOrder(admin)).toEqual(seeded)
    expect([await change(admin, { do: 'up', category: first }), await change(admin, { do: 'down', category: seeded.at(-1) })]).toEqual([{ refused: 'edge' }, { refused: 'edge' }])
    expect((await lines(admin)).slice(0, 2)).toEqual([{ action: 'category_moved', target: template.categories[0].name_vi, detail: null }, { action: 'category_moved', target: template.categories[0].name_vi, detail: null }])
    const answers = await heldUntilAllWait(database.url, [() => change(admin, { do: 'down', category: first }), () => change(admin, { do: 'down', category: first })], 'audit_log')
    expect(answers).toEqual([{ category: first }, { category: first }])
    expect(await inOrder(admin)).toEqual([second, third, first, ...rest])
    expect(await rows(sql`select position from categories where sandbox_id = ${sandboxId} order by position`)).toEqual(seeded.map((_, position) => ({ position })))
    expect((await readCatalog(database.db, sandboxId)).categories.map((category) => category.slug)).toEqual([second, third, first, ...rest])
  })

  test('a category is deleted only when no product points at it, whatever the state of that product; deleted, it is gone from the market and its line in the log keeps its name', async () => {
    const { sandboxId, seller, admin } = await market()
    const [empty, taken] = [await added(admin), await added(admin, 'Đồ cũ')]
    expect(await createProduct(seller, { ...basket, category: taken }, database.db)).toHaveProperty('product')
    const before = await everyRowOf(sandboxId)
    expect([await change(admin, { do: 'delete', category: taken }), await change(admin, { do: 'delete', category: 'thu-cong' })]).toEqual([{ refused: 'products' }, { refused: 'products' }])
    expect(await everyRowOf(sandboxId)).toEqual(before)
    expect(await change(admin, { do: 'delete', category: empty })).toEqual({ category: empty })
    expect([await inOrder(admin), (await readCatalog(database.db, sandboxId)).categories.map((category) => category.slug)]).toEqual([[...seeded, taken], [...seeded, taken]])
    expect((await lines(admin))[0]).toEqual({ action: 'category_deleted', target: 'Đồ Tết', detail: null })
    expect(await change(admin, { do: 'delete', category: empty })).toEqual({ refused: 'missing' })
    expect(await createProduct(seller, { ...basket, category: empty }, database.db)).toMatchObject({ refused: 'category' })
  })

  test('a product being listed in a category while an admin deletes it, each held until both wait: whichever holds the category first is made and the other is refused in plain words, never ended by the database', async () => {
    const { seller, admin } = await market()
    const [listedFirst, deletedFirst] = [await added(admin), await added(admin, 'Đồ cũ')]
    const listing = await heldUntilAllWait<object>(database.url, [() => createProduct(seller, { ...basket, category: listedFirst }, database.db), async () => (await lockWaits(1), change(admin, { do: 'delete', category: listedFirst }))], 'products')
    expect(listing).toEqual([expect.objectContaining({ product: expect.any(String) }), { refused: 'products' }])
    const deleting = await heldUntilAllWait<object>(database.url, [() => change(admin, { do: 'delete', category: deletedFirst }), async () => (await lockWaits(1), createProduct(seller, { ...basket, category: deletedFirst }, database.db))], 'audit_log')
    expect(deleting).toEqual([{ category: deletedFirst }, expect.objectContaining({ refused: 'category' })])
    expect(await inOrder(admin)).toEqual([...seeded, listedFirst])
  })

  test('a sandbox holds a bounded number of categories: with one place left, two that are created at the same moment, each held until both wait, leave one made and one refused as "full", and a deleted one makes room again', async () => {
    const { sandboxId, admin } = await market()
    await database.db.execute(sql`insert into categories (sandbox_id, slug, name_vi, name_en, position) select ${sandboxId}::uuid, 'them-' || n, 'Thêm ' || n, 'More ' || n, 100 + n from generate_series(1, ${categoriesPerSandbox - seeded.length - 1}::int) n`)
    expect((await readCategories(admin, database.db)).room).toBe(1)
    const answers = await heldUntilAllWait<object>(database.url, [() => change(admin, { do: 'create', name: 'Đồ Tết' }), () => change(admin, { do: 'create', name: 'Đồ cũ' })], 'audit_log')
    expect(answers.toSorted((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b)))).toEqual([{ category: expect.any(String) }, { refused: 'full' }])
    expect([(await readCategories(admin, database.db)).room, await rows(sql`select count(*)::int as held from categories where sandbox_id = ${sandboxId}`)]).toEqual([0, [{ held: categoriesPerSandbox }]])
    expect(await change(admin, { do: 'create', name: 'Thêm nữa' })).toEqual({ refused: 'full' })
    expect(await change(admin, { do: 'delete', category: 'them-1' })).toEqual({ category: 'them-1' })
    expect(await change(admin, { do: 'create', name: 'Thêm nữa' })).toHaveProperty('category')
  })

  test('to every caller who does not administer this sandbox now, each category is missing and the list is empty; past the lines a sandbox writes in its life and past the thirty admin changes of a minute every change is refused; and nothing is written', async () => {
    const [{ sandboxId, buyer, seller, admin }, elsewhere] = [await market(), await market()]
    const made = await added(admin)
    const [{ id: suspended }] = await rows<{ id: string }>(sql`insert into users (sandbox_id, email, display_name, role, status) values (${sandboxId}, 'bi-khoa@chomay.example', 'Quản trị bị khóa', 'admin', 'suspended') returning id`)
    const ended = (await market()).admin
    await database.db.execute(sql`update sandboxes set expires_at = now() - interval '1 second' where id = ${ended.sandboxId}`)
    const changes = (caller: Actor | undefined) => [{ do: 'create', name: 'Không được phép' }, { do: 'rename', category: 'thu-cong', name: 'Không được phép' }, { do: 'down', category: 'thoi-trang' }, { do: 'delete', category: made }].map((typed) => change(caller, typed))
    const before = [await everyRowOf(sandboxId), await everyRowOf(elsewhere.sandboxId), await everyRowOf(templateId)]
    expect(await change(elsewhere.admin, { do: 'delete', category: made })).toEqual({ refused: 'missing' })
    for (const caller of [buyer, seller, { ...admin, userId: suspended }, ended, { ...admin, sandboxId: templateId }, { ...seller, role: 'admin' as const }, undefined]) {
      expect(await Promise.all(changes(caller)), JSON.stringify(caller)).toEqual(Array(4).fill({ refused: 'missing' }))
      expect((await readCategories(caller, database.db)).categories, JSON.stringify(caller)).toEqual([])
    }
    expect([await everyRowOf(sandboxId), await everyRowOf(elsewhere.sandboxId), await everyRowOf(templateId)]).toEqual(before)
    await database.db.execute(sql`insert into audit_log (sandbox_id, actor_id, action, target_type, target_id) select ${sandboxId}::uuid, ${admin.userId}, 'user_suspended', 'user', ${admin.userId} from generate_series(1, ${adminActionsPerSandbox - 1}::int)`)
    const spent = await everyRowOf(sandboxId)
    for (const typed of [{ do: 'create', name: 'Quá giới hạn' }, { do: 'rename', category: 'thu-cong', name: 'Quá giới hạn' }, { do: 'down', category: 'thoi-trang' }, { do: 'delete', category: made }]) expect(await change(admin, typed), typed.do).toEqual({ refused: 'spent' })
    await database.db.execute(sql`select pg_sleep(case when extract(second from now()) > 50 then 61 - extract(second from now()) else 0 end)`)
    await database.db.execute(sql`insert into rate_limits (key, window_start, count) values (${`admin:${sandboxId}`}, date_trunc('minute', now()), ${limits.admin.max}) on conflict (key, window_start) do update set count = excluded.count`)
    expect(await Promise.all(changes(admin))).toEqual(Array(4).fill({ refused: 'limit' }))
    expect(await everyRowOf(sandboxId)).toEqual(spent)
  })
})
