import { randomUUID } from 'node:crypto'
import { sql, type SQL } from 'drizzle-orm'
import { Client } from 'pg'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test, vi } from 'vitest'
import { writeTemplate } from '../../../seed/run.mjs'
import { template, templateId } from '../../../seed/template.mjs'
import { matching } from '../../features/search/search'
import { figuresThatDisagree, heldUntilAllWait, migratedDatabase, noDatabase } from '../db/testing'
import { readAudit } from './audit'
import { addToCart, readCart } from './cart'
import { readCatalog } from './catalog'
import { placeOrder } from './checkout'
import { adminActionsPerSandbox, limits } from './limits'
import { moveOrder, readOrder, readShopOrders } from './orders'
import { createProduct, moveProduct, readForReview, readProducts, readQueue, saveProduct, showOrHide } from './products'
import { hideReview, readRatings, readReviews, writeReview } from './reviews'
import { createSandbox } from './sandbox'
import { moveShop, openShop, readShops } from './shops'
import type { Actor } from './users'

const basket = { title: 'Giỏ cói đi chợ', description: 'Giỏ cói đan tay, quai da.', category: 'thu-cong', priceVnd: 180_000, stock: 5, photos: ['gio-may'] }
const cup = 'coc-su-soc-vang-300-ml'
const hat = 'non-la-co-dan-tay'
const home = { recipient: 'Trần Thị Mây', phone: '0123 456 789', line: '7 ngõ Chợ Mây', province: 'Huế' }
const stall = { name: 'Sạp Mới', description: 'Một sạp nhỏ ở góc chợ.', province: 'Huế', picture: 'non-la' }

describe.skipIf(noDatabase)('an admin and the products, shops and ratings of their sandbox, in a database that holds the template', { timeout: 120_000 }, () => {
  let database: Awaited<ReturnType<typeof migratedDatabase>>
  let visitors = 0
  const rows = async <Row>(query: SQL) => (await database.db.execute(query)).rows as Row[]
  const everyRowOf = (sandboxId: string) =>
    rows(sql`select 'p' as t, to_jsonb(p) as row from products p where sandbox_id = ${sandboxId} union all select 's', to_jsonb(s) from shops s where sandbox_id = ${sandboxId}
      union all select 'r', to_jsonb(r) from reviews r where sandbox_id = ${sandboxId} union all select 'u', to_jsonb(u) from users u where sandbox_id = ${sandboxId}
      union all select 'a', to_jsonb(a) from audit_log a where sandbox_id = ${sandboxId} order by 1, 2`)
  const lines = async (admin: Actor) => (await readAudit(admin, {}, database.db)).entries.map(({ action, target, detail }) => ({ action, target, detail }))
  const onSale = async (sandboxId: string) => (await readCatalog(database.db, sandboxId)).products
  const seenOf = async (admin: Actor, product: string) => (await readForReview(admin, { product }, database.db)).product?.seen ?? ''
  const judge = async (admin: Actor | undefined, product: string, to: 'active' | 'rejected', reason?: string) =>
    moveProduct(admin, { product, to, seen: admin ? await seenOf(admin, product) : '', ...(reason !== undefined && { reason }) }, database.db)

  async function market() {
    const made = await createSandbox(`198.51.${Math.floor(++visitors / 250)}.${visitors % 250}`, database.db)
    if ('refused' in made) throw new Error(`refused: ${made.refused}`)
    const who = (user: number, role: Actor['role'], shop?: number): Actor => ({ sandboxId: made.id, userId: template.users[user - 1].id, role, shopId: shop ? template.shops[shop - 1].id : null })
    return { sandboxId: made.id, buyer: who(1, 'buyer'), seller: who(2, 'seller', 1), admin: who(3, 'admin'), sellerB: who(4, 'seller', 2) }
  }
  async function listed(seller: Actor, over: object = {}) {
    const made = await createProduct(seller, { ...basket, ...over }, database.db)
    if (!made.product) throw new Error(`no product: ${made.refused}`)
    return made.product
  }
  async function whileAnotherHolds<Answer>(statement: string, values: unknown[], change: () => Promise<Answer>) {
    const other = new Client({ connectionString: database.url })
    await other.connect()
    try {
      await other.query('begin')
      await other.query(statement, values)
      const changing = change()
      for (let asked = 0; asked < 400 && (await other.query("select 1 from pg_stat_activity where datname = current_database() and wait_event_type = 'Lock'")).rowCount === 0; asked++)
        await new Promise((resolve) => setTimeout(resolve, 25))
      await other.query('commit')
      return await changing
    } finally {
      await other.end()
    }
  }
  async function newcomer(sandboxId: string, email = 'moi@chomay.example'): Promise<Actor> {
    const [{ id }] = await rows<{ id: string }>(sql`insert into users (sandbox_id, email, display_name, role) values (${sandboxId}, ${email}, 'Người mới', 'buyer') returning id`)
    return { sandboxId, userId: id, role: 'buyer', shopId: null }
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

  test('a product a seller lists is on no page until an admin approves it; approved, it is listed, found by a search and bought, and the log names it', async () => {
    const { sandboxId, buyer, seller, admin } = await market()
    const product = await listed(seller)
    expect((await onSale(sandboxId)).map((each) => each.slug)).not.toContain(product)
    expect(await addToCart(buyer, { product, quantity: 1 }, database.db)).toEqual({ refused: 'gone' })
    const queue = await readQueue(admin, {}, database.db)
    expect(queue.products.map((each) => each.slug)).toContain(product)
    const shown = (await readForReview(admin, { product }, database.db)).product
    expect(shown).toMatchObject({ title: basket.title, description: basket.description, status: 'pending', shop: 'may-tre-la', category: 'thu-cong', photos: [{ photo: 'gio-may', alt: expect.any(String) }], moves: ['active', 'rejected'] })
    expect(await judge(admin, product, 'active')).toEqual({ product, status: 'active' })
    expect(matching(await onSale(sandboxId), 'gio coi di cho').map((each) => each.slug)).toContain(product)
    expect(await addToCart(buyer, { product, quantity: 2 }, database.db)).toEqual({ quantity: 2 })
    expect(await placeOrder(buyer, { key: randomUUID(), payment: 'cod', address: home }, database.db)).toHaveProperty('checkout')
    expect((await lines(admin))[0]).toEqual({ action: 'product_approved', target: basket.title, detail: null })
    expect((await readQueue(admin, {}, database.db)).products.map((each) => each.slug)).not.toContain(product)
    expect((await onSale(templateId)).map((each) => each.slug)).not.toContain(product)
  })

  test('a rejected product keeps the reason for its seller and stays off sale; sent in again by an edit of what was reviewed, it waits with no reason, and is approved', async () => {
    const { sandboxId, seller, admin } = await market()
    const product = await listed(seller)
    expect(await judge(admin, product, 'rejected', '  Ảnh\u200b chưa rõ \n sản phẩm  ')).toEqual({ product, status: 'rejected' })
    const mine = async () => (await readProducts(seller, {}, database.db)).products.find((each) => each.slug === product)
    expect(await mine()).toMatchObject({ status: 'rejected', rejectionReason: 'Ảnh chưa rõ sản phẩm' })
    expect(await showOrHide(seller, { product, shown: true }, database.db)).toEqual({ refused: 'state' })
    expect(await saveProduct(seller, { ...basket, product, description: 'Giỏ cói đan tay, quai da bò.', stockSeen: 5 }, database.db)).toMatchObject({ status: 'pending', sentIn: true })
    expect(await mine()).toMatchObject({ status: 'pending', rejectionReason: null })
    expect(await judge(admin, product, 'active')).toEqual({ product, status: 'active' })
    expect((await onSale(sandboxId)).map((each) => each.slug)).toContain(product)
    expect((await lines(admin)).slice(0, 2)).toEqual([{ action: 'product_approved', target: basket.title, detail: null }, { action: 'product_rejected', target: basket.title, detail: 'Ảnh chưa rõ sản phẩm' }])
  })

  test('a product on sale that an admin takes down is rejected with the reason: it leaves the listings, a cart that holds it cannot be ordered, and its seller cannot show it again', async () => {
    const { sandboxId, buyer, seller, admin } = await market()
    expect(await addToCart(buyer, { product: cup, quantity: 1 }, database.db)).toEqual({ quantity: 1 })
    expect(await judge(admin, cup, 'rejected', 'Mô tả sai chất liệu.')).toEqual({ product: cup, status: 'rejected' })
    expect((await onSale(sandboxId)).map((each) => each.slug)).not.toContain(cup)
    expect((await readCart(buyer, database.db)).lines).toMatchObject([{ slug: cup, listed: false }])
    expect(await placeOrder(buyer, { key: randomUUID(), payment: 'cod', address: home }, database.db)).toEqual({ refused: 'gone' })
    expect(await addToCart(buyer, { product: cup, quantity: 1 }, database.db)).toEqual({ refused: 'gone' })
    for (const shown of [true, false]) expect(await showOrHide(seller, { product: cup, shown }, database.db)).toEqual({ refused: 'state' })
    expect((await lines(admin))[0]).toMatchObject({ action: 'product_taken_down', detail: 'Mô tả sai chất liệu.' })
    expect((await onSale(templateId)).map((each) => each.slug)).toContain(cup)
  })

  test('a verdict is given on what its page showed: a product its seller changed since is refused as changed, at the same moment too, and nothing is written', async () => {
    const { sandboxId, seller, admin } = await market()
    const product = await listed(seller)
    const seen = await seenOf(admin, product)
    const approve = () => moveProduct(admin, { product, to: 'active', seen }, database.db)
    expect(await whileAnotherHolds(`update products set title = 'Giỏ cói đổi tên' where sandbox_id = $1 and slug = $2`, [sandboxId, product], approve)).toEqual({ refused: 'changed' })
    expect(await saveProduct(seller, { ...basket, product, title: 'Giỏ cói đổi tên', photos: ['gio-may', 'non-la'], stockSeen: 5 }, database.db)).toMatchObject({ status: 'pending' })
    expect(await approve()).toEqual({ refused: 'changed' })
    expect(await saveProduct(seller, { ...basket, product, title: 'Giỏ cói đổi tên', photos: ['gio-may', 'non-la'], priceVnd: 190_000, stockSeen: 5 }, database.db)).toMatchObject({ status: 'pending' })
    expect(await lines(admin)).toHaveLength(template.audit_log.length)
    expect(await rows(sql`select status from products where sandbox_id = ${sandboxId} and slug = ${product}`)).toEqual([{ status: 'pending' }])
    expect(await judge(admin, product, 'active')).toEqual({ product, status: 'active' })
    expect((await readForReview(admin, { product }, database.db)).product).toMatchObject({ title: 'Giỏ cói đổi tên', priceVnd: 190_000, status: 'active', moves: ['rejected'] })
  })

  test.each([
    [{ product: cup, to: 'active' }, { refused: 'state' }],
    [{ product: cup, to: 'rejected' }, { refused: 'invalid', fields: ['reason'] }],
    [{ product: cup, to: 'rejected', reason: ' \u200b\n ' }, { refused: 'invalid', fields: ['reason'] }],
    [{ product: cup, to: 'rejected', reason: 'ầ'.repeat(201) }, { refused: 'invalid', fields: ['reason'] }],
    [{ product: cup, to: 'hidden', reason: 'Ẩn đi' }, { refused: 'invalid', fields: ['to'] }],
    [{ product: cup, to: 'pending' }, { refused: 'invalid', fields: ['to'] }],
    [{ product: "coc'; drop table products; --", to: 'active' }, { refused: 'invalid', fields: ['product'] }],
    [{ product: 'x'.repeat(121), to: 'active' }, { refused: 'invalid', fields: ['product'] }],
    [{ product: 'khong-co-san-pham-nay', to: 'active' }, { refused: 'missing' }],
    [{ product: cup, to: 'rejected', reason: 'Không có dấu của trang', seen: 'x'.repeat(65) }, { refused: 'invalid', fields: ['seen'] }],
    [{ product: cup, to: 'rejected', reason: 'Dấu của trang khác', seen: 'khac' }, { refused: 'changed' }],
    [null, { refused: 'invalid', fields: ['undefined'] }],
  ])('a verdict of %j is answered %j, and nothing is written', async (typed, answer) => {
    const { sandboxId, admin } = await market()
    const before = await everyRowOf(sandboxId)
    expect(await moveProduct(admin, typed && { seen: await seenOf(admin, cup), ...typed }, database.db)).toEqual(answer)
    expect(await everyRowOf(sandboxId)).toEqual(before)
  })

  test('a hidden, a rejected and a waiting product take no take-down, and a waiting one no second approval by a second admin at the same moment', async () => {
    const { sandboxId, seller, admin } = await market()
    expect(await showOrHide(seller, { product: cup, shown: false }, database.db)).toMatchObject({ status: 'hidden' })
    expect(await judge(admin, cup, 'rejected', 'Đang ẩn')).toEqual({ refused: 'state' })
    const product = await listed(seller)
    const [{ id: second }] = await rows<{ id: string }>(sql`insert into users (sandbox_id, email, display_name, role) values (${sandboxId}, 'hai-quan-tri@chomay.example', 'Quản trị thứ hai', 'admin') returning id`)
    const seen = await seenOf(admin, product)
    const approving = [admin, { ...admin, userId: second }].map((each) => () => moveProduct(each, { product, to: 'active', seen }, database.db))
    const answers = await heldUntilAllWait(database.url, approving, 'audit_log')
    expect(answers.map((answer) => JSON.stringify(answer)).toSorted()).toEqual([JSON.stringify({ product, status: 'active' }), '{"refused":"state"}'])
    expect(await rows(sql`select count(*)::int as lines from audit_log where sandbox_id = ${sandboxId} and action = 'product_approved'`)).toEqual([{ lines: 1 }])
    expect(await judge(admin, product, 'rejected', 'Gỡ xuống')).toEqual({ product, status: 'rejected' })
    expect(await judge(admin, product, 'rejected', 'Lần nữa')).toEqual({ refused: 'state' })
  })

  test('the queue shows ten to a page, the longest wait first, with how many products stand in each state; a state or a page that is none is refused, and a page past the last is the last', async () => {
    const { sandboxId, seller, admin } = await market()
    await database.db.execute(sql`update products set status = 'active' where sandbox_id = ${sandboxId}`)
    for (let made = 1; made <= 8; made++) await listed(seller, { title: `Giỏ cói số ${made}` })
    await database.db.execute(sql`update products set status = 'pending', created_at = now() + interval '1 hour' where sandbox_id = ${sandboxId} and slug in (${cup}, ${hat})`)
    await database.db.execute(sql`update products set created_at = now() - make_interval(mins => 9 - right(title, 1)::int) where sandbox_id = ${sandboxId} and title like 'Giỏ cói số %'`)
    const first = await readQueue(admin, {}, database.db)
    expect(first).toMatchObject({ status: 'pending', page: 1, pages: 1, counts: { pending: 10, active: template.products.length - 2 } })
    expect(first.products.map((each) => each.title).slice(0, 8)).toEqual(Array.from({ length: 8 }, (_, at) => `Giỏ cói số ${at + 1}`))
    expect(first.products[0]).toEqual({ slug: expect.stringMatching(/^gio-coi-so-1-[a-z0-9]{5}$/), title: 'Giỏ cói số 1', status: 'pending', rejectionReason: null, priceVnd: 180_000, dealPriceVnd: null, shopName: 'Mây Tre Lá', photo: 'gio-may', alt: expect.any(String) })
    await database.db.execute(sql`update products set status = 'pending' where sandbox_id = ${sandboxId} and slug = 'luoc-go-thi-cong'`)
    expect(await readQueue(admin, { page: 9 }, database.db)).toMatchObject({ page: 2, pages: 2, products: [{ slug: expect.any(String) }] })
    expect((await readQueue(admin, { status: 'active' }, database.db)).products).toHaveLength(10)
    expect(await readQueue(admin, { status: 'rejected', page: 3 }, database.db)).toMatchObject({ products: [], page: 1, pages: 1 })
    for (const typed of [{ status: 'deleted' }, { page: 0 }, { page: 1.5 }, { page: '2' }, { page: 1_001 }, null]) expect(await readQueue(admin, typed, database.db), JSON.stringify(typed)).toMatchObject({ products: [], refused: 'missing' })
    for (const typed of [{ product: "x' or '1'='1" }, { product: 'khong-co' }, {}, null]) expect(await readForReview(admin, typed, database.db), JSON.stringify(typed)).toEqual({ refused: 'missing' })
  })

  test('a shop a buyer asks for waits; approved, it is open and its owner sells; rejected with a reason, its owner stays a buyer and may ask again', async () => {
    const { sandboxId, admin } = await market()
    const [asking, refused] = [await newcomer(sandboxId), await newcomer(sandboxId, 'khac@chomay.example')]
    const { shop } = await openShop(asking, stall, database.db)
    const { shop: other } = await openShop(refused, { ...stall, name: 'Sạp Khác' }, database.db)
    if (!shop || !other) throw new Error('no shop for the test')
    expect((await readShops(admin, { status: 'pending' }, database.db)).shops).toMatchObject([{ slug: other, owner: 'Người mới', products: 0, openOrders: 0 }, { slug: shop, name: 'Sạp Mới', ownerEmail: 'moi@chomay.example' }])
    expect(await createProduct({ ...asking, role: 'seller' }, basket, database.db)).toEqual({ refused: 'missing' })
    expect(await moveShop(admin, { shop, to: 'active' }, database.db)).toEqual({ shop, status: 'active' })
    expect(await moveShop(admin, { shop: other, to: 'rejected', reason: 'Tên sạp trùng với sạp khác.' }, database.db)).toEqual({ shop: other, status: 'rejected' })
    expect(await rows(sql`select u.email, u.role, s.status from users u join shops s on s.sandbox_id = u.sandbox_id and s.owner_id = u.id where u.sandbox_id = ${sandboxId} and s.slug in (${shop}, ${other}) order by 1`)).toEqual([
      { email: 'khac@chomay.example', role: 'buyer', status: 'rejected' },
      { email: 'moi@chomay.example', role: 'seller', status: 'active' },
    ])
    expect(await createProduct({ ...asking, role: 'seller' }, basket, database.db)).toMatchObject({ status: 'pending' })
    expect((await readCatalog(database.db, sandboxId)).shops.map((each) => each.slug)).toContain(shop)
    expect(await openShop(refused, { ...stall, name: 'Sạp Đổi Tên' }, database.db)).toEqual({ shop: other })
    expect((await readShops(admin, {}, database.db)).counts).toEqual({ pending: 1, active: template.shops.length + 1 })
    expect((await lines(admin)).slice(0, 2)).toEqual([{ action: 'shop_rejected', target: 'Sạp Đổi Tên', detail: 'Tên sạp trùng với sạp khác.' }, { action: 'shop_approved', target: 'Sạp Mới', detail: null }])
  })

  test('a suspended shop leaves the listings and the search at once, a line of its products can no longer be bought and a checkout that holds one is refused; its orders stay with its seller; opened again, all of it is back', async () => {
    const { sandboxId, buyer, seller, admin } = await market()
    const ofTheShop = async () => (await onSale(sandboxId)).filter((each) => each.shop === 'may-tre-la').length
    const [before, open] = [await ofTheShop(), (await readShopOrders(seller, { status: 'pending' }, database.db)).orders]
    expect(await addToCart(buyer, { product: cup, quantity: 1 }, database.db)).toEqual({ quantity: 1 })
    expect(await moveShop(admin, { shop: 'may-tre-la', to: 'suspended', reason: 'Chờ bổ sung giấy tờ.' }, database.db)).toEqual({ shop: 'may-tre-la', status: 'suspended' })
    expect(await ofTheShop()).toBe(0)
    expect(matching(await onSale(sandboxId), 'coc su soc vang').map((each) => each.slug)).not.toContain(cup)
    expect((await readCatalog(database.db, sandboxId)).shops.map((each) => each.slug)).not.toContain('may-tre-la')
    expect((await readCart(buyer, database.db)).lines).toMatchObject([{ slug: cup, listed: false }])
    expect(await addToCart(buyer, { product: hat, quantity: 1 }, database.db)).toEqual({ refused: 'gone' })
    expect(await placeOrder(buyer, { key: randomUUID(), payment: 'cod', address: home }, database.db)).toEqual({ refused: 'gone' })
    expect((await readShops(admin, { status: 'suspended' }, database.db)).shops).toMatchObject([{ slug: 'may-tre-la', status: 'suspended', openOrders: 4 }])
    expect(await moveOrder(seller, { id: open[0].id, to: 'confirmed' }, database.db)).toEqual({ moved: 'confirmed' })
    for (const to of ['suspended', 'rejected'] as const) expect(await moveShop(admin, { shop: 'may-tre-la', to, reason: 'Lần nữa' }, database.db)).toEqual({ refused: 'state' })
    expect(await moveShop(admin, { shop: 'may-tre-la', to: 'active' }, database.db)).toEqual({ shop: 'may-tre-la', status: 'active' })
    expect(await ofTheShop()).toBe(before)
    expect(await placeOrder(buyer, { key: randomUUID(), payment: 'cod', address: home }, database.db)).toHaveProperty('checkout')
    expect((await lines(admin)).slice(0, 2)).toEqual([{ action: 'shop_reactivated', target: 'Mây Tre Lá', detail: null }, { action: 'shop_suspended', target: 'Mây Tre Lá', detail: 'Chờ bổ sung giấy tờ.' }])
    expect((await onSale(templateId)).some((each) => each.shop === 'may-tre-la')).toBe(true)
  })

  test.each([
    [{ shop: 'may-tre-la', to: 'active' }, { refused: 'state' }],
    [{ shop: 'may-tre-la', to: 'rejected', reason: 'Không chờ duyệt' }, { refused: 'state' }],
    [{ shop: 'may-tre-la', to: 'suspended' }, { refused: 'invalid', fields: ['reason'] }],
    [{ shop: 'may-tre-la', to: 'suspended', reason: 'ầ'.repeat(201) }, { refused: 'invalid', fields: ['reason'] }],
    [{ shop: 'may-tre-la', to: 'pending' }, { refused: 'invalid', fields: ['to'] }],
    [{ shop: "x'; drop table shops; --", to: 'active' }, { refused: 'invalid', fields: ['shop'] }],
    [{ shop: 'khong-co-sap-nay', to: 'active' }, { refused: 'missing' }],
    [null, { refused: 'invalid', fields: ['undefined'] }],
  ])('a move of a shop of %j is answered %j, and nothing is written', async (typed, answer) => {
    const { sandboxId, admin } = await market()
    const before = await everyRowOf(sandboxId)
    expect(await moveShop(admin, typed, database.db)).toEqual(answer)
    expect(await everyRowOf(sandboxId)).toEqual(before)
  })

  test('a hidden rating leaves its product\'s page, average and count in the same change, once, also when two admins hide it at the same moment; the figures stay what the rows add up to', async () => {
    const { sandboxId, admin } = await market()
    const figures = async () => (await rows<{ rating_sum: number; rating_count: number }>(sql`select rating_sum, rating_count from products where sandbox_id = ${sandboxId} and slug = ${hat}`))[0]
    const theHat = template.products.find((each) => each.slug === hat)
    const [first, second] = template.reviews.filter((review) => review.product_id === theHat?.id)
    const before = await figures()
    expect(await hideReview(admin, { review: first.id, reason: 'Lời lẽ không phù hợp.' }, database.db)).toEqual({ review: first.id, status: 'hidden' })
    expect(await figures()).toEqual({ rating_sum: before.rating_sum - first.rating, rating_count: before.rating_count - 1 })
    expect(await readReviews(database.db, sandboxId, hat)).toMatchObject({ count: before.rating_count - 1, sum: before.rating_sum - first.rating })
    expect(await hideReview(admin, { review: first.id, reason: 'Lần nữa' }, database.db)).toEqual({ refused: 'state' })
    const [{ id: other }] = await rows<{ id: string }>(sql`insert into users (sandbox_id, email, display_name, role) values (${sandboxId}, 'hai-quan-tri@chomay.example', 'Quản trị thứ hai', 'admin') returning id`)
    const hiding = [admin, { ...admin, userId: other }].map((each) => () => hideReview(each, { review: second.id, reason: 'Cùng lúc' }, database.db))
    const answers = await heldUntilAllWait(database.url, hiding, 'audit_log')
    expect(answers.map((answer) => JSON.stringify(answer)).toSorted()).toEqual(['{"refused":"state"}', JSON.stringify({ review: second.id, status: 'hidden' })])
    expect(await figures()).toEqual({ rating_sum: before.rating_sum - first.rating - second.rating, rating_count: before.rating_count - 2 })
    expect((await figuresThatDisagree(database.db)).rows).toEqual([])
    expect(await readRatings(admin, { status: 'hidden' }, database.db)).toMatchObject({ counts: { hidden: 2, visible: template.reviews.length - 2 }, page: 1, pages: 1, reviews: [{ status: 'hidden', product: hat }, { status: 'hidden', product: hat }] })
    expect((await lines(admin))[0]).toEqual({ action: 'review_hidden', target: 'Nón lá cọ đan tay', detail: 'Cùng lúc' })
    const ofItsAuthor = template.order_items.find((item) => item.id === first.order_item_id)
    const itsOrder = await readOrder({ ...admin, userId: first.author_id, role: 'buyer' }, { id: ofItsAuthor?.order_id }, database.db)
    expect(itsOrder.order?.items.find((item) => item.id === ofItsAuthor?.id)?.review, 'its author still reads it, and is told that it was hidden').toEqual({ rating: first.rating, body: first.body, hidden: true })
    expect((await readReviews(database.db, templateId, hat)).count).toBe(before.rating_count)
  })

  test('an admin who hides a rating while its product is being rated by a buyer, each held until both wait: neither is ended by the database, both are made, and the figures are what the rows add up to', async () => {
    const { sandboxId, buyer, admin } = await market()
    const toRate = template.order_items.find((item) => item.title.startsWith('Cà phê Robusta') && !template.reviews.some((review) => review.order_item_id === item.id))
    const shown = template.reviews.find((review) => review.product_id === toRate?.product_id)
    const answers = await heldUntilAllWait<object>(database.url, [() => hideReview(admin, { review: shown?.id, reason: 'Cùng lúc với một đánh giá mới' }, database.db), () => writeReview(buyer, { item: toRate?.id, rating: 5 }, database.db)], 'audit_log')
    expect(answers).toEqual([{ review: shown?.id, status: 'hidden' }, { product: 'ca-phe-robusta-rang-moc-500-g' }])
    expect((await figuresThatDisagree(database.db)).rows).toEqual([])
    expect(await rows(sql`select count(*)::int as lines from audit_log where sandbox_id = ${sandboxId} and action = 'review_hidden'`)).toEqual([{ lines: 1 }])
  })

  test('the ratings are listed ten to a page, the newest first; what is no rating, no state and no page is refused, and nothing is written', async () => {
    const { sandboxId, admin } = await market()
    const all = await readRatings(admin, {}, database.db)
    expect(all).toMatchObject({ page: 1, pages: Math.ceil(template.reviews.length / 10), counts: { visible: template.reviews.length } })
    expect(all.reviews).toHaveLength(10)
    expect(all.reviews[0]).toEqual({ id: expect.any(String), rating: expect.any(Number), body: expect.any(String), status: 'visible', at: expect.any(Date), author: expect.any(String), product: expect.any(String), title: expect.any(String) })
    expect((await readRatings(admin, { page: 999 }, database.db)).page).toBe(all.pages)
    for (const typed of [{ status: 'deleted' }, { page: 0 }, { page: '1' }, null]) expect(await readRatings(admin, typed, database.db), JSON.stringify(typed)).toMatchObject({ reviews: [], refused: 'missing' })
    const before = await everyRowOf(sandboxId)
    const one = all.reviews[0].id
    for (const [typed, answer] of [
      [{ review: one }, { refused: 'invalid', fields: ['reason'] }],
      [{ review: one, reason: ' \u200b ' }, { refused: 'invalid', fields: ['reason'] }],
      [{ review: 'không phải id', reason: 'x' }, { refused: 'invalid', fields: ['review'] }],
      [{ review: randomUUID(), reason: 'Không có' }, { refused: 'missing' }],
    ] as const)
      expect(await hideReview(admin, typed, database.db), JSON.stringify(typed)).toEqual(answer)
    expect(await everyRowOf(sandboxId)).toEqual(before)
  })

  test('to every caller who does not administer this sandbox now, each product, shop and rating is missing, the lists are empty, and nothing is written', async () => {
    const [{ sandboxId, buyer, seller, admin }, elsewhere] = [await market(), await market()]
    const product = await listed(seller)
    const seen = await seenOf(admin, product)
    const [{ id: rating }] = (await readRatings(admin, {}, database.db)).reviews
    const [{ id: suspended }] = await rows<{ id: string }>(sql`insert into users (sandbox_id, email, display_name, role, status) values (${sandboxId}, 'bi-khoa@chomay.example', 'Quản trị bị khóa', 'admin', 'suspended') returning id`)
    const ended = (await market()).admin
    await database.db.execute(sql`update sandboxes set expires_at = now() - interval '1 second' where id = ${ended.sandboxId}`)
    const before = [await everyRowOf(sandboxId), await everyRowOf(elsewhere.sandboxId)]
    expect(await moveProduct(elsewhere.admin, { product, to: 'active', seen }, database.db)).toEqual({ refused: 'missing' })
    for (const caller of [buyer, seller, { ...admin, userId: suspended }, ended, { ...admin, sandboxId: templateId }, { ...seller, role: 'admin' as const }, undefined]) {
      const tried = JSON.stringify(caller)
      expect(await moveProduct(caller, { product: cup, to: 'rejected', reason: 'Không được phép', seen }, database.db), tried).toEqual({ refused: 'missing' })
      expect(await moveShop(caller, { shop: 'may-tre-la', to: 'suspended', reason: 'Không được phép' }, database.db), tried).toEqual({ refused: 'missing' })
      expect(await hideReview(caller, { review: rating, reason: 'Không được phép' }, database.db), tried).toEqual({ refused: 'missing' })
      expect(await readForReview(caller, { product: cup }, database.db), tried).toEqual({ refused: 'missing' })
      expect([(await readQueue(caller, {}, database.db)).products, (await readShops(caller, {}, database.db)).shops, (await readRatings(caller, {}, database.db)).reviews], tried).toEqual([[], [], []])
    }
    expect([await everyRowOf(sandboxId), await everyRowOf(elsewhere.sandboxId)]).toEqual(before)
  })

  test('every change of moderation is one of the thirty a minute and one of the lines a sandbox writes in its life: past either it is refused and nothing changes', async () => {
    const { sandboxId, admin } = await market()
    const [{ id: rating }] = (await readRatings(admin, {}, database.db)).reviews
    const changes = async () => [
      await judge(admin, cup, 'rejected', 'Quá giới hạn'),
      await moveShop(admin, { shop: 'may-tre-la', to: 'suspended', reason: 'Quá giới hạn' }, database.db),
      await hideReview(admin, { review: rating, reason: 'Quá giới hạn' }, database.db),
    ]
    await database.db.execute(sql`insert into audit_log (sandbox_id, actor_id, action, target_type, target_id) select ${sandboxId}::uuid, ${admin.userId}, 'user_suspended', 'user', ${admin.userId} from generate_series(1, ${adminActionsPerSandbox}::int)`)
    const before = await everyRowOf(sandboxId)
    expect(await changes()).toEqual([{ refused: 'spent' }, { refused: 'spent' }, { refused: 'spent' }])
    await database.db.execute(sql`select pg_sleep(case when extract(second from now()) > 50 then 61 - extract(second from now()) else 0 end)`)
    await database.db.execute(sql`insert into rate_limits (key, window_start, count) values (${`admin:${sandboxId}`}, date_trunc('minute', now()), ${limits.admin.max}) on conflict (key, window_start) do update set count = excluded.count`)
    expect(await changes()).toEqual([{ refused: 'limit' }, { refused: 'limit' }, { refused: 'limit' }])
    expect(await everyRowOf(sandboxId)).toEqual(before)
  })
})
