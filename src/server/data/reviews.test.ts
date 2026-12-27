import { randomUUID } from 'node:crypto'
import { sql } from 'drizzle-orm'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test, vi } from 'vitest'
import { leftToRate } from '../../../seed/orders.mjs'
import { writeTemplate } from '../../../seed/run.mjs'
import { template, templateId } from '../../../seed/template.mjs'
import { figuresThatDisagree, heldUntilAllWait, migratedDatabase, noDatabase } from '../db/testing'
import { addToCart } from './cart'
import { readCatalog } from './catalog'
import { placeOrder } from './checkout'
import { cartLines, limits, reviewsPerSandbox } from './limits'
import { moveOrder, readOrder, readOrders } from './orders'
import { longestReview, readReviews, reviewsToAPage, writeReview } from './reviews'
import { createSandbox } from './sandbox'
import type { Actor } from './users'

const hat = 'non-la-co-dan-tay'
const home = { recipient: 'Trần Thị Mây', phone: '0123 456 789', line: '7 ngõ Chợ Mây, phường Thuận Hóa', province: 'Huế' }
const seededOnTheHat = 5
const waiting = template.order_items.find((item) => item.title.startsWith('Cà phê Robusta') && !template.reviews.some((review) => review.order_item_id === item.id))?.id ?? ''

describe.skipIf(noDatabase)('ratings, in a database that holds the template', { timeout: 120_000 }, () => {
  let database: Awaited<ReturnType<typeof migratedDatabase>>
  let visitors = 0
  const rows = async <Row>(query: ReturnType<typeof sql>) => (await database.db.execute(query)).rows as Row[]
  const rate = (actor: Actor | undefined, item: unknown, over: object = {}) => writeReview(actor, { item, rating: 4, body: 'Nón đẹp, đan đều tay.', ...over }, database.db)
  const figures = async (sandboxId: string, slug = hat) => (await rows<{ rating_sum: number; rating_count: number }>(sql`select rating_sum, rating_count from products where sandbox_id = ${sandboxId} and slug = ${slug}`))[0]
  const written = (sandboxId: string) => rows<{ rating: number; body: string; status: string }>(sql`select rating, body, status from reviews where sandbox_id = ${sandboxId} and id not in (select id from reviews where sandbox_id = ${templateId}) order by created_at, id`)

  async function market() {
    const made = await createSandbox(`198.51.${Math.floor(++visitors / 250)}.${visitors % 250}`, database.db)
    if ('refused' in made) throw new Error(`refused: ${made.refused}`)
    const who = (user: number, role: Actor['role'], shop?: number): Actor => ({ sandboxId: made.id, userId: template.users[user - 1].id, role, shopId: shop ? template.shops[shop - 1].id : null })
    return { sandboxId: made.id, buyer: who(1, 'buyer'), seller: who(2, 'seller', 1), admin: who(3, 'admin'), sellerB: who(4, 'seller', 2) }
  }

  async function bought(buyer: Actor, seller: Actor | undefined, reached: 'pending' | 'confirmed' | 'shipping' | 'delivered' | 'cancelled' = 'delivered') {
    expect(await addToCart(buyer, { product: hat, quantity: 1 }, database.db)).toEqual({ quantity: 1 })
    const { checkout } = await placeOrder(buyer, { key: randomUUID(), payment: 'cod', address: home }, database.db)
    const [order] = (await readOrders(buyer, { checkout: checkout?.id }, database.db)).orders
    const path = reached === 'cancelled' ? ['cancelled'] : ['confirmed', 'shipping', 'delivered'].slice(0, ['pending', 'confirmed', 'shipping', 'delivered'].indexOf(reached))
    for (const to of path) expect(await moveOrder(seller, { id: order.id, to, ...(to === 'cancelled' && { reason: 'Hết hàng.' }) }, database.db), to).toEqual({ moved: to })
    return { order: order.id, item: order.items[0].id }
  }

  beforeAll(async () => {
    database = await migratedDatabase()
    await writeTemplate(database.url)
  }, 60_000)
  afterAll(() => database?.close())
  beforeEach(async () => {
    vi.stubEnv('IP_HASH_SECRET', 'a-secret-for-tests-only-0123456789')
    await database.db.execute(sql`delete from rate_limits`)
    await database.db.execute(sql`delete from sandboxes where not is_template`)
  })
  afterEach(() => void vi.unstubAllEnvs())

  test('the template and a new sandbox hold figures that are exactly what their rows add up to, and the demo buyer starts with one delivered line still to rate', async () => {
    const { sandboxId, buyer } = await market()
    expect((await figuresThatDisagree(database.db)).rows).toEqual([])
    expect(await rows(sql`select sandbox_id = ${sandboxId} as copied, count(*)::int as held, sum(rating)::int as stars from reviews group by 1 order by 1`)).toEqual([{ copied: false, held: 43, stars: 201 }, { copied: true, held: 43, stars: 201 }])
    const before = await figures(sandboxId, leftToRate)
    expect(await rate(buyer, waiting, { rating: 5 })).toEqual({ product: leftToRate })
    expect(await figures(sandboxId, leftToRate)).toEqual({ rating_sum: before.rating_sum + 5, rating_count: before.rating_count + 1 })
    expect([await figures(templateId, leftToRate), (await figuresThatDisagree(database.db)).rows]).toEqual([before, []])
  })

  test('a buyer rates a delivered line of their own once: the rating and the product\'s sum and count are written together, the lists and the product page read the same figures, and a second rating of the line is refused', async () => {
    const { sandboxId, buyer, seller } = await market()
    const { order, item } = await bought(buyer, seller)
    const before = await figures(sandboxId)
    expect(before).toEqual({ rating_sum: 24, rating_count: seededOnTheHat })
    expect(await rate(buyer, item)).toEqual({ product: hat })
    expect([await written(sandboxId), await figures(sandboxId)]).toEqual([[{ rating: 4, body: 'Nón đẹp, đan đều tay.', status: 'visible' }], { rating_sum: 28, rating_count: 6 }])
    const [page, listed] = [await readReviews(database.db, sandboxId, hat), (await readCatalog(database.db, sandboxId)).products.find((product) => product.slug === hat)]
    expect([page.count, page.sum, page.reviews[0]]).toEqual([listed?.ratingCount, listed?.ratingSum, { author: 'Người mua thử', rating: 4, body: 'Nón đẹp, đan đều tay.' }])
    expect([await rate(buyer, item, { rating: 1 }), await figures(sandboxId), await written(sandboxId)]).toMatchObject([{ refused: 'reviewed' }, { rating_sum: 28, rating_count: 6 }, [{ rating: 4 }]])
    expect((await readOrder(buyer, { id: order }, database.db)).order?.items[0]).toMatchObject({ id: item, review: { rating: 4, body: 'Nón đẹp, đan đều tay.' } })
    expect((await figuresThatDisagree(database.db)).rows).toEqual([])
  })

  test.each(['pending', 'confirmed', 'shipping', 'cancelled'] as const)('a line of an order that is %s cannot be rated yet, or ever: nothing is written', async (reached) => {
    const { sandboxId, buyer, seller } = await market()
    const { item } = await bought(buyer, seller, reached)
    expect([await rate(buyer, item), await written(sandboxId), await figures(sandboxId)]).toEqual([{ refused: 'early' }, [], { rating_sum: 24, rating_count: seededOnTheHat }])
  })

  test('a line is rated by its own buyer only: to another buyer, to the seller who sold it and to the same buyer in another sandbox it is missing, an admin and nobody are refused, and a rating in one sandbox leaves the same line of another unrated', async () => {
    const { sandboxId, buyer, seller, sellerB, admin } = await market()
    const elsewhere = await market()
    const { item } = await bought(buyer, seller)
    const [{ id }] = await rows<{ id: string }>(sql`insert into users (sandbox_id, email, display_name, role) values (${sandboxId}, 'khac@chomay.example', 'Người mua khác', 'buyer') returning id`)
    const other: Actor = { sandboxId, userId: id, role: 'buyer', shopId: null }
    expect([await rate(other, item), await rate(seller, item), await rate(sellerB, item), await rate(elsewhere.buyer, item), await rate(buyer, randomUUID())]).toEqual(Array(5).fill({ refused: 'missing' }))
    expect([await rate(admin, item), await rate(undefined, item), await written(sandboxId)]).toEqual([{ refused: 'role' }, { refused: 'nobody' }, []])
    expect(await rate(buyer, waiting)).toEqual({ product: leftToRate })
    expect([await written(elsewhere.sandboxId), await figures(elsewhere.sandboxId, leftToRate), await rate(elsewhere.buyer, waiting, { rating: 2 })]).toEqual([[], await figures(templateId, leftToRate), { product: leftToRate }])
    expect((await figuresThatDisagree(database.db)).rows).toEqual([])
  })

  test('nobody rates a product of their own shop, even if an order of theirs for it exists and was delivered', async () => {
    const { sandboxId, seller } = await market()
    const [{ item }] = await rows<{ item: string }>(sql`
      with paid as (
        insert into checkouts (sandbox_id, buyer_id, idempotency_key, payment_method, subtotal_vnd, discount_vnd, shipping_vnd, total_vnd)
        values (${sandboxId}, ${seller.userId}, gen_random_uuid(), 'cod', 95000, 0, 15000, 110000) returning id),
      placed as (
        insert into orders (sandbox_id, checkout_id, shop_id, status, payment_status, subtotal_vnd, discount_vnd, shipping_vnd, total_vnd, recipient, phone, address_line, province)
        select ${sandboxId}, id, ${seller.shopId}, 'delivered', 'paid', 95000, 0, 15000, 110000, 'Chủ', '0123 456 789', '1 ngõ', 'Huế' from paid returning id)
      insert into order_items (sandbox_id, order_id, product_id, title, unit_price_vnd, quantity, line_total_vnd)
      select ${sandboxId}, placed.id, p.id, p.title, 95000, 1, 95000 from placed, products p where p.sandbox_id = ${sandboxId} and p.slug = ${hat} returning id as item`)
    expect([await rate(seller, item), await written(sandboxId)]).toEqual([{ refused: 'own' }, []])
  })

  test.each([
    ['no stars', { rating: undefined }, ['rating']],
    ['0 stars', { rating: 0 }, ['rating']],
    ['6 stars', { rating: 6 }, ['rating']],
    ['4.5 stars', { rating: 4.5 }, ['rating']],
    ['stars typed as text', { rating: '5' }, ['rating']],
    ['stars that are no number', { rating: Number.NaN }, ['rating']],
    [`${longestReview + 1} characters`, { body: 'ầ'.repeat(longestReview + 1) }, ['body']],
    ['words that are no text', { body: ['Nón đẹp.'] }, ['body']],
    ['a line that is no id', { item: "1' or '1'='1" }, ['item']],
  ])('a rating with %s is refused, names the field, and nothing is written', async (_, over, fields) => {
    const { sandboxId, buyer, seller } = await market()
    const { item } = await bought(buyer, seller)
    expect([await rate(buyer, 'item' in over ? over.item : item, over), await written(sandboxId)]).toEqual([{ refused: 'invalid', fields }, []])
  })

  test('the words of a rating are hostile text: they are tidied by src/domain, kept as plain text at their longest, may be left out, and the table itself refuses stars outside 1 to 5, longer words and a second rating of a line', async () => {
    const { sandboxId, buyer, seller } = await market()
    const lines = [await bought(buyer, seller), await bought(buyer, seller), await bought(buyer, seller)]
    const typed = ' <script>alert(1)</script>\u0000\r\n<img src=x onerror=1>\u202e  a\u0301\u0301\u0301\u0301\u0301 \u200b'
    expect([await rate(buyer, lines[0].item, { body: typed }), await rate(buyer, lines[1].item, { body: undefined, rating: 1 }), await rate(buyer, lines[2].item, { body: ` ${'ầ'.repeat(longestReview)}\n`, rating: 5 })]).toEqual(Array(3).fill({ product: hat }))
    expect(await written(sandboxId)).toEqual([
      { rating: 4, body: '<script>alert(1)</script> <img src=x onerror=1> á\u0301\u0301\u0301', status: 'visible' },
      { rating: 1, body: '', status: 'visible' },
      { rating: 5, body: 'ầ'.repeat(longestReview), status: 'visible' },
    ])
    const [{ id }] = await rows<{ id: string }>(sql`select id from reviews where sandbox_id = ${sandboxId} and order_item_id = ${lines[0].item}`)
    const refused = (query: ReturnType<typeof sql>, constraint: string) => expect(database.db.execute(query), constraint).rejects.toMatchObject({ cause: { constraint } })
    await refused(sql`update reviews set rating = 6 where sandbox_id = ${sandboxId} and id = ${id}`, 'reviews_rating_one_to_five')
    await refused(sql`update reviews set rating = 0 where sandbox_id = ${sandboxId} and id = ${id}`, 'reviews_rating_one_to_five')
    await refused(sql`update reviews set body = repeat('a', ${longestReview + 1}::int) where sandbox_id = ${sandboxId} and id = ${id}`, 'reviews_body_within_its_bound')
    await refused(sql`insert into reviews (sandbox_id, order_item_id, product_id, author_id, rating) select sandbox_id, order_item_id, product_id, author_id, 5 from reviews where sandbox_id = ${sandboxId} and id = ${id}`, 'reviews_one_for_an_order_item')
    await refused(sql`insert into reviews (sandbox_id, order_item_id, product_id, author_id, rating) select ${sandboxId}, order_item_id, product_id, author_id, 5 from reviews where sandbox_id = ${templateId} limit 1`, 'reviews_one_for_an_order_item')
  })

  test('two ratings of one line at the same moment, each held until both are in their transaction: one is written and counted, the other is told the line is rated', async () => {
    const { sandboxId, buyer, seller } = await market()
    const { item } = await bought(buyer, seller)
    const answers = await heldUntilAllWait(database.url, [() => rate(buyer, item, { rating: 5 }), () => rate(buyer, item, { rating: 1 })], 'reviews')
    expect(answers.toSorted((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b)))).toEqual([{ product: hat }, { refused: 'reviewed' }])
    const [kept] = await written(sandboxId)
    expect([(await written(sandboxId)).length, await figures(sandboxId)]).toEqual([1, { rating_sum: 24 + kept.rating, rating_count: seededOnTheHat + 1 }])
  })

  test('the 21st rating of an hour in one sandbox is refused, and another sandbox still rates', async () => {
    const [here, there] = [await market(), await market()]
    await database.db.execute(sql`insert into rate_limits (key, window_start, count) values (${`review:${here.sandboxId}`}, to_timestamp(floor(extract(epoch from now()) / 3600) * 3600), ${limits.review.max})`)
    expect([await rate(here.buyer, waiting), await written(here.sandboxId), await rate(there.buyer, waiting)]).toEqual([{ refused: 'limit' }, [], { product: leftToRate }])
  })

  test(`a sandbox writes ${reviewsPerSandbox} ratings in its life and no more, the ones of the history it started with not among them: the next is refused and leaves no row and no figure changed`, async () => {
    const { sandboxId, buyer } = await market()
    const lines: { id: string; slug: string }[] = []
    for (let from = 0; from <= reviewsPerSandbox; from += cartLines) {
      await database.db.execute(sql`insert into cart_items (sandbox_id, user_id, product_id, quantity) select sandbox_id, ${buyer.userId}, id, 1 from products where sandbox_id = ${sandboxId} and status = 'active' order by slug limit ${Math.min(cartLines, reviewsPerSandbox + 1 - from)} offset ${from}`)
      const { checkout } = await placeOrder(buyer, { key: randomUUID(), payment: 'cod', address: home }, database.db)
      await database.db.execute(sql`update orders set status = 'delivered' where sandbox_id = ${sandboxId} and checkout_id = ${checkout?.id}`)
      lines.push(...(await readOrders(buyer, { checkout: checkout?.id }, database.db)).orders.flatMap((order) => order.items))
    }
    expect(lines).toHaveLength(reviewsPerSandbox + 1)
    for (const [nth, line] of lines.slice(0, reviewsPerSandbox).entries()) {
      if (nth % limits.review.max === 0) await database.db.execute(sql`delete from rate_limits`)
      expect(await rate(buyer, line.id), String(nth)).toHaveProperty('product')
    }
    await database.db.execute(sql`delete from rate_limits`)
    const last = lines[reviewsPerSandbox]
    const before = await figures(sandboxId, last.slug)
    expect([await rate(buyer, last.id), await figures(sandboxId, last.slug), (await written(sandboxId)).length]).toEqual([{ refused: 'full' }, before, reviewsPerSandbox])
    expect(await rows(sql`select count(*)::int as held from reviews where sandbox_id = ${sandboxId}`)).toEqual([{ held: template.reviews.length + reviewsPerSandbox }])
  })

  test('the ratings of a product are read five to a page, newest first; a page past the last is the last, a hidden rating is not shown or counted, and a product or a page that is not one reads nothing', async () => {
    const { sandboxId, buyer, seller } = await market()
    const { item } = await bought(buyer, seller)
    expect(await rate(buyer, item, { rating: 3, body: 'Mới nhất.' })).toEqual({ product: hat })
    const first = await readReviews(database.db, sandboxId, hat)
    expect([first.count, first.sum, first.page, first.pages, first.reviews.length, first.reviews[0]]).toEqual([seededOnTheHat + 1, 27, 1, 2, reviewsToAPage, { author: 'Người mua thử', rating: 3, body: 'Mới nhất.' }])
    const second = await readReviews(database.db, sandboxId, hat, 2)
    expect([second.page, second.reviews.length, await readReviews(database.db, sandboxId, hat, 1_000)]).toEqual([2, 1, second])
    expect(new Set([...first.reviews, ...second.reviews].map((review) => review.body)).size).toBe(seededOnTheHat + 1)
    await database.db.execute(sql`update reviews set status = 'hidden' where sandbox_id = ${sandboxId} and order_item_id = ${item}`)
    expect(await readReviews(database.db, sandboxId, hat)).toMatchObject({ count: seededOnTheHat, sum: 24, pages: 1 })
    expect(await readReviews(database.db, sandboxId, 'phin-ca-phe-inox-kem-ly-thuy-tinh')).toEqual({ count: 0, sum: 0, page: 1, pages: 1, reviews: [] })
    for (const [product, page] of [["non-la' or 1=1 --", 1], ['Nón lá', 1], ['x'.repeat(121), 1], [hat, 0], [hat, 1.5], [hat, 1_001], [hat, Number.NaN]] as const)
      expect(await readReviews(database.db, sandboxId, product, page), `${product} ${page}`).toMatchObject({ count: 0, reviews: [] })
    await database.db.execute(sql`update sandboxes set expires_at = now() - interval '1 second' where id = ${sandboxId}`)
    expect(await readReviews(database.db, sandboxId, hat)).toMatchObject({ count: 0, reviews: [] })
  })
})
