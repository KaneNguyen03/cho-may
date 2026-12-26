import { randomUUID } from 'node:crypto'
import { sql } from 'drizzle-orm'
import { Client } from 'pg'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test, vi } from 'vitest'
import { writeTemplate } from '../../../seed/run.mjs'
import { templateId, walletVnd } from '../../../seed/template.mjs'
import { asAnotherSandbox, migratedDatabase, noDatabase, strangersMark } from '../db/testing'
import { readAddress } from './address'
import { addToCart } from './cart'
import { placeOrder, readCheckout } from './checkout'
import { limits } from './limits'
import { readOrders } from './orders'
import { removeExpired } from './sandbox'
import { enterAs, readVisitor, type Actor } from './users'
import { readWallet } from './wallet'

const hat = 'non-la-co-dan-tay'
const cup = 'coc-su-soc-vang-300-ml'
const chilli = 'ot-chi-thien-tuoi-300-g'
const home = { recipient: 'Trần Thị Mây', phone: '0123 456 789', line: '7 ngõ Chợ Mây, phường Thuận Hóa', province: 'Huế' }
const twoShops = { subtotalVnd: 316_000, discountVnd: 0, shippingVnd: 15_000, totalVnd: 331_000 }
const orderColumns = 'sandbox_id, checkout_id, shop_id, payment_status, subtotal_vnd, discount_vnd, shipping_vnd, total_vnd, recipient, phone, address_line, province'

describe.skipIf(noDatabase)('the checkout, in a database that holds the template', { timeout: 120_000 }, () => {
  let database: Awaited<ReturnType<typeof migratedDatabase>>
  let visitors = 0
  const rows = async <Row>(query: ReturnType<typeof sql>) => (await database.db.execute(query)).rows as Row[]
  const add = (actor: Actor, product: string, quantity = 1) => addToCart(actor, { product, quantity }, database.db)
  const order = (actor: Actor | undefined, over: object = {}) => placeOrder(actor, { key: randomUUID(), payment: 'wallet', address: home, ...over }, database.db)
  const stockOf = (sandboxId: string, ...slugs: string[]) =>
    rows<{ slug: string; stock: number }>(sql`select slug, stock from products where sandbox_id = ${sandboxId} and slug in ${slugs} order by slug`)

  async function everyRow(sandboxId?: string) {
    const tables = await rows<{ name: string }>(sql`select table_name::text as name from information_schema.columns where table_schema = 'public' and column_name = 'sandbox_id'`)
    const held = tables.map(({ name }) => sql`select ${name}::text as held, sandbox_id::text as sandbox, to_jsonb(each)::text as kept from ${sql.identifier(name)} each`)
    const all = await rows<{ held: string; sandbox: string; kept: string }>(sql`${sql.join(held, sql` union all `)} order by 1, 2, 3`)
    return sandboxId ? all.filter((row) => row.sandbox === sandboxId) : all
  }

  async function enter(role = 'buyer'): Promise<Actor> {
    const { session } = await enterAs(undefined, role, `203.0.113.${++visitors}`, database.db)
    const actor = session && (await readVisitor(session.tokenHash, database.db))?.actor
    if (!actor) throw new Error('no sandbox for the test')
    return actor
  }

  async function moreBuyers(sandboxId: string, count: number): Promise<Actor[]> {
    const made = await rows<{ id: string }>(sql`
      insert into users (sandbox_id, email, display_name, role, wallet_vnd)
      select ${sandboxId}::uuid, 'mua' || n || '@chomay.example', 'Người mua ' || n, 'buyer', ${walletVnd}::int from generate_series(1, ${count}::int) n returning id`)
    return made.map(({ id }) => ({ sandboxId, userId: id, role: 'buyer', shopId: null }))
  }

  async function heldUntilAllWait<Answer>(presses: (() => Promise<Answer>)[]) {
    const gate = new Client({ connectionString: database.url })
    await gate.connect()
    try {
      await gate.query('create function wait_at_the_gate() returns trigger language plpgsql as $$ begin perform pg_advisory_xact_lock_shared(14); return new; end $$')
      await gate.query('create trigger held_at_the_gate before insert on checkouts for each row execute function wait_at_the_gate()')
      await gate.query('select pg_advisory_lock(14)')
      const answers = Promise.allSettled(presses.map((press) => press()))
      for (let asked = 0; asked < 400; asked++) {
        const waiting = await gate.query("select 1 from pg_stat_activity where datname = current_database() and wait_event_type = 'Lock'")
        if (waiting.rowCount === presses.length) break
        await new Promise((resolve) => setTimeout(resolve, 25))
      }
      await gate.query('select pg_advisory_unlock(14)')
      return (await answers).map((answer) => (answer.status === 'fulfilled' ? answer.value : { failed: String(answer.reason.cause ?? answer.reason) }))
    } finally {
      await gate.query('drop trigger held_at_the_gate on checkouts')
      await gate.query('drop function wait_at_the_gate()')
      await gate.end()
    }
  }

  async function withTwoShopsInTheCart(role = 'buyer') {
    const buyer = await enter(role)
    expect([await add(buyer, hat, 2), await add(buyer, chilli, 3), await add(buyer, cup)]).toEqual([{ quantity: 2 }, { quantity: 3 }, { quantity: 1 }])
    return buyer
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

  test('a cart of two shops becomes one order for each shop, priced by the rules, with stock, wallet, ledger, address and cart changed together', async () => {
    const buyer = await withTwoShopsInTheCart()
    const shown = await readCheckout(buyer, database.db)
    expect(shown).toMatchObject({ ...twoShops, shops: [{ shop: 'may-tre-la', subtotalVnd: 259_000, shippingVnd: 0, totalVnd: 259_000 }, { shop: 'vuon-cao-nguyen', subtotalVnd: 57_000, shippingVnd: 15_000, totalVnd: 72_000 }] })
    const before = await stockOf(buyer.sandboxId, cup, hat, chilli)
    const key = randomUUID()
    const { checkout } = await order(buyer, { key })
    expect(checkout).toEqual({ id: expect.any(String), paymentMethod: 'wallet', totalVnd: twoShops.totalVnd })
    const { orders } = await readOrders(buyer, { checkout: checkout?.id }, database.db)
    expect(orders.map(({ shop, status, paymentStatus, subtotalVnd, discountVnd, shippingVnd, totalVnd }) => ({ shop, status, paymentStatus, subtotalVnd, discountVnd, shippingVnd, totalVnd }))).toEqual(
      shown.shops.map(({ shop, subtotalVnd, discountVnd, shippingVnd, totalVnd }) => ({ shop, status: 'pending', paymentStatus: 'paid', subtotalVnd, discountVnd, shippingVnd, totalVnd })),
    )
    expect(orders.map((placed) => placed.items)).toEqual(shown.shops.map((shop) => shop.lines.toSorted((a, b) => a.title.localeCompare(b.title, 'vi'))))
    expect(orders[0]).toMatchObject({ recipient: home.recipient, phone: home.phone, addressLine: home.line, province: home.province, paymentMethod: 'wallet' })
    expect(orders[0].items).toEqual([
      { slug: cup, title: 'Cốc sứ sọc vàng 300 ml', titleEn: expect.any(String), unitPriceVnd: 69_000, quantity: 1, lineTotalVnd: 69_000, photo: expect.any(String), alt: expect.any(String) },
      { slug: hat, title: 'Nón lá cọ đan tay', titleEn: expect.any(String), unitPriceVnd: 95_000, quantity: 2, lineTotalVnd: 190_000, photo: 'non-la', alt: expect.any(String) },
    ])
    expect(await stockOf(buyer.sandboxId, cup, hat, chilli)).toEqual(before.map(({ slug, stock }) => ({ slug, stock: stock - { [cup]: 1, [hat]: 2, [chilli]: 3 }[slug]! })))
    expect(await readWallet(buyer, database.db)).toEqual({
      balanceVnd: walletVnd - twoShops.totalVnd,
      entries: [{ amountVnd: -twoShops.totalVnd, reason: 'payment', checkoutId: checkout?.id, orderId: null, at: expect.any(Date) }, { amountVnd: walletVnd, reason: 'seed', checkoutId: null, orderId: null, at: expect.any(Date) }],
    })
    expect(await readAddress(buyer, database.db)).toEqual({ address: home })
    expect(await readCheckout(buyer, database.db)).toEqual({ shops: [], blocked: 'empty' })
    expect(await rows(sql`
      select c.buyer_id = ${buyer.userId} and c.idempotency_key = ${key} as mine, c.subtotal_vnd, c.discount_vnd, c.shipping_vnd, c.total_vnd,
        (select sum(total_vnd)::int from orders o where o.sandbox_id = c.sandbox_id and o.checkout_id = c.id) as orders_vnd,
        (select sum(line_total_vnd)::int from order_items i where i.sandbox_id = c.sandbox_id) as lines_vnd,
        (select jsonb_agg(distinct jsonb_build_array(from_status, to_status, actor_id = ${buyer.userId}, actor_role)) from order_events e where e.sandbox_id = c.sandbox_id) as events,
        (select count(*)::int from order_events e where e.sandbox_id = c.sandbox_id) as moves
      from checkouts c where c.sandbox_id = ${buyer.sandboxId}`)).toEqual([
      { mine: true, subtotal_vnd: 316_000, discount_vnd: 0, shipping_vnd: 15_000, total_vnd: 331_000, orders_vnd: 331_000, lines_vnd: 316_000, events: [[null, 'pending', true, 'buyer']], moves: 2 },
    ])
  })

  test('cash on delivery leaves the wallet alone: the orders are unpaid and the ledger has no new entry, also for a buyer with an empty wallet', async () => {
    const buyer = await withTwoShopsInTheCart()
    await database.db.execute(sql`update users set wallet_vnd = 0 where sandbox_id = ${buyer.sandboxId} and id = ${buyer.userId}`)
    const { checkout } = await order(buyer, { payment: 'cod' })
    expect(checkout).toMatchObject({ paymentMethod: 'cod', totalVnd: twoShops.totalVnd })
    const { orders } = await readOrders(buyer, {}, database.db)
    expect(orders.map((placed) => [placed.paymentMethod, placed.paymentStatus])).toEqual([['cod', 'unpaid'], ['cod', 'unpaid']])
    expect(await readWallet(buyer, database.db)).toMatchObject({ balanceVnd: 0, entries: [{ reason: 'seed' }] })
  })

  test('eight buyers order the last unit, each held until all eight are in their transaction: one order, stock 0, and seven are told it is sold out with nothing of theirs written', async () => {
    const first = await enter()
    const buyers = [first, ...(await moreBuyers(first.sandboxId, 7))]
    for (const buyer of buyers) await add(buyer, hat)
    await database.db.execute(sql`update products set stock = 1 where sandbox_id = ${first.sandboxId} and slug = ${hat}`)
    const answers = await heldUntilAllWait(buyers.map((buyer) => () => order(buyer)))
    expect(answers.map((answer) => ('failed' in answer ? answer.failed : (answer.refused ?? 'ordered'))).toSorted()).toEqual(['ordered', ...Array(7).fill('soldOut')])
    expect(await rows(sql`
      select stock, (select count(*)::int from orders where sandbox_id = p.sandbox_id) as orders,
        (select sum(quantity)::int from order_items where sandbox_id = p.sandbox_id) as units,
        (select count(*)::int from wallet_entries where sandbox_id = p.sandbox_id and reason = 'payment') as payments,
        (select count(*)::int from cart_items where sandbox_id = p.sandbox_id) as still_in_carts,
        (select sum(wallet_vnd)::int from users where sandbox_id = p.sandbox_id and role = 'buyer') as wallets
      from products p where sandbox_id = ${first.sandboxId} and slug = ${hat}`)).toEqual([
      { stock: 0, orders: 1, units: 1, payments: 1, still_in_carts: 7, wallets: 8 * walletVnd - 110_000 },
    ])
  })

  test('eight buyers whose carts hold the same products, put in in opposite order, all get their order, and the stock falls by exactly what they bought', async () => {
    const first = await enter()
    const buyers = [first, ...(await moreBuyers(first.sandboxId, 7))]
    for (const [index, buyer] of buyers.entries()) for (const slug of index % 2 ? [hat, cup, chilli] : [chilli, cup, hat]) await add(buyer, slug)
    const before = await stockOf(first.sandboxId, cup, hat, chilli)
    const answers = await Promise.all(buyers.map((buyer, index) => order(buyer, { payment: index % 2 ? 'cod' : 'wallet' })))
    expect(answers.map((answer) => answer.checkout?.totalVnd)).toEqual(Array(8).fill(164_000 + 34_000))
    expect(await stockOf(first.sandboxId, cup, hat, chilli)).toEqual(before.map(({ slug, stock }) => ({ slug, stock: stock - 8 })))
    expect(await rows(sql`select count(*)::int as orders, count(distinct checkout_id)::int as checkouts from orders where sandbox_id = ${first.sandboxId}`)).toEqual([{ orders: 16, checkouts: 8 }])
  })

  test('a key that was used before answers with the first result and orders nothing twice, also when it is pressed twice at the same moment', async () => {
    const buyer = await withTwoShopsInTheCart()
    const key = randomUUID()
    const [once, twice] = (await heldUntilAllWait([() => order(buyer, { key }), () => order(buyer, { key })])) as Awaited<ReturnType<typeof order>>[]
    expect(once.checkout).toEqual({ id: expect.any(String), paymentMethod: 'wallet', totalVnd: twoShops.totalVnd })
    expect(twice).toEqual(once)
    await add(buyer, hat, 5)
    const written = await everyRow(buyer.sandboxId)
    expect(await order(buyer, { key, payment: 'cod', address: { ...home, recipient: 'Người khác' } })).toEqual(once)
    expect(await everyRow(buyer.sandboxId)).toEqual(written)
    expect(await rows(sql`select count(*)::int as checkouts, (select count(*)::int from orders) as orders, (select wallet_vnd from users where sandbox_id = ${buyer.sandboxId} and id = ${buyer.userId}) as wallet from checkouts`)).toEqual([{ checkouts: 1, orders: 2, wallet: walletVnd - twoShops.totalVnd }])
  })

  test('one buyer presses twice at the same moment under two keys, as from two tabs: the cart is ordered once, and the other press is told it is empty', async () => {
    const buyer = await withTwoShopsInTheCart()
    const answers = await heldUntilAllWait([() => order(buyer), () => order(buyer)])
    expect(answers.map((answer) => ('failed' in answer ? answer.failed : (answer.refused ?? 'ordered'))).toSorted()).toEqual(['empty', 'ordered'])
    expect(await rows(sql`
      select (select count(*)::int from checkouts) as checkouts, (select count(*)::int from orders) as orders, wallet_vnd as wallet
      from users where sandbox_id = ${buyer.sandboxId} and id = ${buyer.userId}`)).toEqual([{ checkouts: 1, orders: 2, wallet: walletVnd - twoShops.totalVnd }])
  })

  test('a key shows its order to the buyer who used it and to nobody else: another buyer of the sandbox, or the same user id in another sandbox, orders their own cart under it', async () => {
    const [mine, elsewhere] = [await withTwoShopsInTheCart(), await enter()]
    const [neighbour] = await moreBuyers(mine.sandboxId, 1)
    expect([elsewhere.userId, elsewhere.sandboxId === mine.sandboxId]).toEqual([mine.userId, false])
    const key = randomUUID()
    const first = await order(mine, { key })
    expect([await order(neighbour, { key }), await order(elsewhere, { key })]).toEqual([{ refused: 'empty' }, { refused: 'empty' }])
    await add(neighbour, hat)
    await add(elsewhere, cup)
    const [theirs, far] = [await order(neighbour, { key }), await order(elsewhere, { key })]
    expect([theirs.checkout?.totalVnd, far.checkout?.totalVnd]).toEqual([110_000, 84_000])
    expect(new Set([first.checkout?.id, theirs.checkout?.id, far.checkout?.id]).size).toBe(3)
    for (const [reader, own] of [[mine, first], [neighbour, theirs], [elsewhere, far]] as const) {
      const { orders } = await readOrders(reader, {}, database.db)
      expect(new Set(orders.map((placed) => placed.checkoutId))).toEqual(new Set([own.checkout?.id]))
      for (const other of [first, theirs, far].filter((each) => each !== own))
        expect(await readOrders(reader, { checkout: other.checkout?.id }, database.db)).toEqual({ orders: [] })
    }
  })

  test.each([
    ['a product its seller hid', (buyer: Actor) => sql`update products set status = 'hidden' where sandbox_id = ${buyer.sandboxId} and slug = ${cup}`, 'gone'],
    ['a product of a shop that is no longer open', (buyer: Actor) => sql`update shops set status = 'suspended' where sandbox_id = ${buyer.sandboxId} and slug = 'vuon-cao-nguyen'`, 'gone'],
    ['a product of the buyer\'s own shop', (buyer: Actor) => sql`update shops set owner_id = ${buyer.userId} where sandbox_id = ${buyer.sandboxId} and slug = 'may-tre-la'`, 'own'],
    ['more of a product than is left', (buyer: Actor) => sql`update products set stock = 1 where sandbox_id = ${buyer.sandboxId} and slug = ${hat}`, 'soldOut'],
    ['a wallet one đồng short', (buyer: Actor) => sql`update users set wallet_vnd = ${twoShops.totalVnd - 1} where sandbox_id = ${buyer.sandboxId} and id = ${buyer.userId}`, 'wallet'],
    ['a buyer who was suspended', (buyer: Actor) => sql`update users set status = 'suspended' where sandbox_id = ${buyer.sandboxId} and id = ${buyer.userId}`, 'nobody'],
    ['a sandbox that has expired', (buyer: Actor) => sql`update sandboxes set expires_at = now() - interval '1 second' where id = ${buyer.sandboxId}`, 'nobody'],
  ] as const)('a checkout with %s is refused, and nothing is written', async (_, change, why) => {
    const buyer = await withTwoShopsInTheCart()
    await database.db.execute(change(buyer))
    const before = await everyRow()
    expect(await order(buyer)).toEqual({ refused: why })
    expect(await everyRow()).toEqual(before)
    expect(before.filter((row) => row.held === 'cart_items')).toHaveLength(3)
  })

  test('a wallet that holds exactly the total pays it and is left with nothing', async () => {
    const buyer = await withTwoShopsInTheCart()
    await database.db.execute(sql`update users set wallet_vnd = ${twoShops.totalVnd} where sandbox_id = ${buyer.sandboxId} and id = ${buyer.userId}`)
    expect(await order(buyer)).toHaveProperty('checkout')
    expect(await readWallet(buyer, database.db)).toMatchObject({ balanceVnd: 0 })
  })

  test('nobody, an admin, an actor who names the template and a buyer with an empty cart order nothing', async () => {
    const [buyer, admin, empty] = [await withTwoShopsInTheCart(), await enter('admin'), await enter()]
    await database.db.execute(sql`insert into cart_items (sandbox_id, user_id, product_id, quantity) select ${templateId}::uuid, user_id, product_id, quantity from cart_items where sandbox_id = ${buyer.sandboxId}`)
    const before = await everyRow()
    for (const [actor, why] of [[undefined, 'nobody'], [admin, 'role'], [{ ...buyer, sandboxId: templateId }, 'nobody'], [empty, 'empty']] as const) {
      expect(await order(actor), why).toEqual({ refused: why })
      expect((await readCheckout(actor, database.db)).shops, why).toEqual([])
      expect((await readOrders(actor, {}, database.db)).orders, why).toEqual([])
      expect((await readWallet(actor, database.db)).entries, why).toEqual(actor === empty ? [expect.objectContaining({ reason: 'seed' })] : [])
      expect((await readAddress(actor, database.db)).address, why).toEqual(actor === empty ? expect.any(Object) : undefined)
    }
    expect(await everyRow()).toEqual(before)
  })

  test.each([
    ['no key', { key: undefined }],
    ['a key that is no UUID', { key: "1' or '1'='1" }],
    ['a payment method that does not exist', { payment: 'card' }],
    ['no address', { address: undefined }],
    ['a recipient of 61 letters', { address: { ...home, recipient: 'a'.repeat(61) } }],
    ['a recipient with a control character', { address: { ...home, recipient: 'Mây\u0000' } }],
    ['a telephone number with letters', { address: { ...home, phone: '0123 456 78x' } }],
    ['a telephone number of 30 digits', { address: { ...home, phone: '0'.repeat(30) } }],
    ['an address line of 201 letters', { address: { ...home, line: 'a'.repeat(201) } }],
    ['a province that is not on the list', { address: { ...home, province: 'Atlantis' } }],
    ['an address that is a list', { address: [home] }],
  ])('%s is refused before any row is read, and spends none of the hour\'s checkouts', async (_, over) => {
    const buyer = await withTwoShopsInTheCart()
    await database.db.execute(sql`delete from rate_limits`)
    const before = await everyRow()
    expect(await order(buyer, over)).toEqual({ refused: 'invalid', fields: [expect.stringMatching(/^(key|payment|address(\.\w+)?)$/)] })
    expect(await everyRow()).toEqual(before)
    expect(await rows(sql`select key from rate_limits`)).toEqual([])
  })

  test('a typed total, price or buyer is never read: the order costs what the rules say', async () => {
    const buyer = await withTwoShopsInTheCart()
    const forged = { totalVnd: 1, subtotalVnd: 1, shippingVnd: 0, discountVnd: 315_999, buyerId: randomUUID(), sandboxId: templateId, lines: [{ product: hat, quantity: 1, priceVnd: 1 }] }
    expect(await order(buyer, forged)).toMatchObject({ checkout: { totalVnd: twoShops.totalVnd } })
    expect(await rows(sql`select sandbox_id = ${buyer.sandboxId} and buyer_id = ${buyer.userId} as mine, total_vnd from checkouts`)).toEqual([{ mine: true, total_vnd: twoShops.totalVnd }])
  })

  test('a checkout whose orders add up past what an amount may be is refused, shown as such, and is no server error; one đồng less is ordered', async () => {
    const buyer = await enter()
    const priced = (slug: string, price: number) => database.db.execute(sql`update products set price_vnd = ${price}, deal_price_vnd = null where sandbox_id = ${buyer.sandboxId} and slug = ${slug}`)
    await add(buyer, hat)
    await add(buyer, chilli)
    await priced(chilli, 80_000)
    for (const tooMuch of [2_147_400_000, 2_147_483_647, 2_147_388_648]) {
      await priced(hat, tooMuch)
      const before = await everyRow()
      expect([await order(buyer, { payment: 'cod' }), await readCheckout(buyer, database.db)], String(tooMuch)).toEqual([{ refused: 'amount' }, { shops: [], blocked: 'amount' }])
      expect(await everyRow()).toEqual(before)
    }
    await priced(hat, 2_147_388_647)
    expect(await order(buyer, { payment: 'cod' })).toMatchObject({ checkout: { totalVnd: 2_147_483_647 } })
  })

  test('the 21st checkout of an hour in one sandbox is refused, a key used before still answers, and another sandbox still orders', async () => {
    const [buyer, elsewhere] = [await withTwoShopsInTheCart(), await withTwoShopsInTheCart()]
    const key = randomUUID()
    const first = await order(buyer, { key })
    await add(buyer, hat)
    await database.db.execute(sql`update rate_limits set count = ${limits.checkout.max} where key = ${`checkout:${buyer.sandboxId}`}`)
    expect([await order(buyer), await order(buyer, { key })]).toEqual([{ refused: 'limit' }, first])
    expect(await order(elsewhere)).toHaveProperty('checkout')
    expect(await rows(sql`select count(*)::int as checkouts from checkouts`)).toEqual([{ checkouts: 2 }])
  })

  test.each([
    ['an order whose total is one đồng off', sql`update orders set total_vnd = total_vnd + 1`, 'orders_total_adds_up'],
    ['an order with a negative fee', sql`update orders set shipping_vnd = -1, total_vnd = total_vnd - shipping_vnd - 1`, 'orders_parts_in_range'],
    ['an order discounted by more than its lines', sql`update orders set discount_vnd = subtotal_vnd + 1, total_vnd = shipping_vnd - 1`, 'orders_parts_in_range'],
    ['a checkout whose total is one đồng off', sql`update checkouts set total_vnd = total_vnd - 1`, 'checkouts_total_adds_up'],
    ['a checkout with a negative discount', sql`update checkouts set discount_vnd = -1, total_vnd = total_vnd + 1`, 'checkouts_parts_in_range'],
    ['a line whose total is not its price times its quantity', sql`update order_items set line_total_vnd = line_total_vnd + 1`, 'order_items_line_total'],
    ['a line of no units', sql`update order_items set quantity = 0, line_total_vnd = 0`, 'order_items_price_and_quantity_positive'],
    ['a second order for one shop in one checkout', sql`insert into orders (${sql.raw(orderColumns)}) select ${sql.raw(orderColumns)} from orders limit 1`, 'orders_one_per_shop_in_a_checkout'],
    ['a second checkout under one key of one buyer', sql`insert into checkouts (sandbox_id, buyer_id, idempotency_key, payment_method, subtotal_vnd, discount_vnd, shipping_vnd, total_vnd) select sandbox_id, buyer_id, idempotency_key, 'cod', 1, 0, 0, 1 from checkouts`, 'checkouts_key_per_buyer'],
    ['a payment that adds to the wallet', sql`update wallet_entries set amount_vnd = 1 where reason = 'payment'`, 'wallet_entries_reason_matches_what_it_moves'],
    ['a payment that belongs to no checkout', sql`update wallet_entries set checkout_id = null where reason = 'payment'`, 'wallet_entries_reason_matches_what_it_moves'],
    ['a second payment for one checkout', sql`insert into wallet_entries (sandbox_id, user_id, amount_vnd, reason, checkout_id) select sandbox_id, user_id, -1, 'payment', checkout_id from wallet_entries where reason = 'payment'`, 'wallet_entries_one_payment_for_a_checkout'],
    ['a wallet below zero', sql`update users set wallet_vnd = -1 where is_demo and role = 'buyer'`, 'users_wallet_not_negative'],
    ['stock below zero', sql`update products set stock = -1 where slug = ${hat}`, 'products_stock_not_negative'],
    ['a second address for one user', sql`insert into addresses (sandbox_id, user_id, recipient, phone, line, province) select sandbox_id, user_id, recipient, phone, line, province from addresses`, 'addresses_one_per_user'],
    ['removing a product an order line points at', sql`delete from products where slug = ${hat} and not sandbox_id = ${templateId}`, 'order_items_product'],
    ['removing a buyer who has a checkout', sql`delete from users where (sandbox_id, id) in (select sandbox_id, buyer_id from checkouts)`, 'checkouts_buyer'],
  ])('the database itself refuses %s', async (_, statement, constraint) => {
    await order(await withTwoShopsInTheCart())
    const before = await everyRow()
    await expect(database.db.execute(statement)).rejects.toMatchObject({ cause: { constraint } })
    expect(await everyRow()).toEqual(before)
  })

  test('a row of the new tables that points into another sandbox is refused, and a product only another sandbox has cannot be ordered', async () => {
    const [mine, theirs] = [await withTwoShopsInTheCart(), await withTwoShopsInTheCart()]
    await order(theirs)
    const [{ id: onlyTheirs }] = await rows<{ id: string }>(sql`insert into users (sandbox_id, email, display_name, role) values (${theirs.sandboxId}, 'rieng@chomay.example', 'Riêng', 'buyer') returning id`)
    const [{ id: product }] = await rows<{ id: string }>(sql`
      insert into products (sandbox_id, shop_id, category_id, slug, title, description, title_folded, price_vnd, stock, status)
      select sandbox_id, shop_id, category_id, 'chi-o-day', 'Chỉ ở đây', '', 'chi o day', 1000, 5, 'active' from products where sandbox_id = ${theirs.sandboxId} and slug = ${hat} returning id`)
    const [placed] = await rows<{ checkout: string; order: string }>(sql`select checkout_id as checkout, id as order from orders where sandbox_id = ${theirs.sandboxId} limit 1`)
    const here = sql`${mine.sandboxId}::uuid`
    const refused = (statement: ReturnType<typeof sql>, constraint: string) => expect(database.db.execute(statement), constraint).rejects.toMatchObject({ cause: { constraint } })
    await refused(sql`insert into addresses (sandbox_id, user_id, recipient, phone, line, province) values (${here}, ${onlyTheirs}, 'a', '0', 'a', 'Huế')`, 'addresses_user')
    await refused(sql`insert into checkouts (sandbox_id, buyer_id, idempotency_key, payment_method, subtotal_vnd, discount_vnd, shipping_vnd, total_vnd) values (${here}, ${onlyTheirs}, gen_random_uuid(), 'cod', 1, 0, 0, 1)`, 'checkouts_buyer')
    await refused(sql`insert into orders (${sql.raw(orderColumns)}) select ${here}, ${sql.raw(orderColumns.replace('sandbox_id, ', ''))} from orders where id = ${placed.order}`, 'orders_checkout')
    await refused(sql`insert into order_items (sandbox_id, order_id, product_id, title, unit_price_vnd, quantity, line_total_vnd) select ${here}, ${placed.order}, id, 'a', 1, 1, 1 from products where sandbox_id = ${here} and slug = ${hat}`, 'order_items_order')
    await refused(sql`insert into order_events (sandbox_id, order_id, to_status, actor_id, actor_role) values (${here}, ${placed.order}, 'pending', ${mine.userId}, 'buyer')`, 'order_events_order')
    await refused(sql`insert into wallet_entries (sandbox_id, user_id, amount_vnd, reason, checkout_id) values (${here}, ${mine.userId}, -1, 'payment', ${placed.checkout})`, 'wallet_entries_checkout')
    await refused(sql`insert into wallet_entries (sandbox_id, user_id, amount_vnd, reason, order_id) values (${here}, ${mine.userId}, 1, 'refund', ${placed.order})`, 'wallet_entries_order')
    await refused(sql`insert into wallet_entries (sandbox_id, user_id, amount_vnd, reason) values (${here}, ${onlyTheirs}, 1, 'seed')`, 'wallet_entries_user')
    await refused(sql`insert into cart_items (sandbox_id, user_id, product_id, quantity) values (${here}, ${mine.userId}, ${product}, 1)`, 'cart_items_product')
    expect([await add(mine, 'chi-o-day'), await add(theirs, 'chi-o-day')]).toEqual([{ refused: 'gone' }, { quantity: 1 }])
    const { checkout } = await order(mine)
    const { orders } = await readOrders(mine, { checkout: checkout?.id }, database.db)
    expect(orders.flatMap((each) => each.items.map((item) => item.slug)).toSorted()).toEqual([cup, hat, chilli].toSorted())
  })

  test('orders, wallet, address and the price of a cart are read in the actor\'s own sandbox only, though buyers and products have the same ids in every sandbox', async () => {
    const [mine, theirs] = [await withTwoShopsInTheCart(), await withTwoShopsInTheCart()]
    const ordered = { mine: await order(mine), theirs: await order(theirs, { address: { ...home, recipient: 'Người lạ' } }) }
    for (const buyer of [mine, theirs]) await add(buyer, cup)
    const reads = (actor: Actor) =>
      Promise.all([readOrders(actor, {}, database.db), readWallet(actor, database.db), readAddress(actor, database.db), readCheckout(actor, database.db)])
    const alone = await reads(mine)
    const asThem = JSON.stringify(await asAnotherSandbox(database.db, theirs.sandboxId, () => reads(theirs)))
    expect(asThem.split(strangersMark).length).toBeGreaterThan(20)
    expect(asThem).toContain(`Người lạ${strangersMark}`)
    expect(asThem).toContain(ordered.theirs.checkout?.id)
    expect(asThem).not.toContain(ordered.mine.checkout?.id)
    expect(await reads(mine)).toEqual(alone)
    expect(JSON.stringify(alone)).toContain(ordered.mine.checkout?.id)
    expect(JSON.stringify(alone)).not.toContain(ordered.theirs.checkout?.id)
    expect(alone[0].orders).toHaveLength(2)
    expect(await readOrders(mine, { checkout: ordered.theirs.checkout?.id }, database.db)).toEqual({ orders: [] })
    expect(await readOrders(mine, { checkout: "x' or true --" }, database.db)).toEqual({ orders: [], refused: 'invalid' })
    const [neighbour] = await moreBuyers(mine.sandboxId, 1)
    expect(await reads(neighbour)).toEqual([{ orders: [] }, { balanceVnd: walletVnd, entries: [] }, { address: undefined }, { shops: [], blocked: 'empty' }])
  })

  test('a sandbox that ends takes its orders, lines, events, ledger and addresses with it, and nothing of another sandbox or of the template', async () => {
    const [gone, kept] = [await withTwoShopsInTheCart(), await withTwoShopsInTheCart()]
    await order(gone)
    await order(kept, { payment: 'cod' })
    const before = { kept: await everyRow(kept.sandboxId), template: await everyRow(templateId) }
    expect(new Set((await everyRow(gone.sandboxId)).map((row) => row.held))).toEqual(
      new Set(['addresses', 'categories', 'checkouts', 'order_events', 'order_items', 'orders', 'product_images', 'products', 'sessions', 'shops', 'users', 'wallet_entries']),
    )
    await database.db.execute(sql`update sandboxes set expires_at = now() - interval '1 second' where id = ${gone.sandboxId}`)
    expect(await removeExpired(database.db)).toMatchObject({ sandboxes: 1 })
    expect(await everyRow(gone.sandboxId)).toEqual([])
    expect({ kept: await everyRow(kept.sandboxId), template: await everyRow(templateId) }).toEqual(before)
    expect(before.template.filter((row) => ['addresses', 'wallet_entries'].includes(row.held))).toHaveLength(4)
  })
})
