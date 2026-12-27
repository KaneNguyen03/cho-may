import { randomUUID } from 'node:crypto'
import { sql } from 'drizzle-orm'
import { Client } from 'pg'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test, vi } from 'vitest'
import { writeTemplate } from '../../../seed/run.mjs'
import { templateId, walletVnd } from '../../../seed/template.mjs'
import { asAnotherSandbox, migratedDatabase, noDatabase, strangersMark, templateWithoutHistory } from '../db/testing'
import { readAddress } from './address'
import { addToCart } from './cart'
import { placeOrder, readCheckout, seenAs } from './checkout'
import { cartLines, checkoutsPerSandbox, limits } from './limits'
import { cancelOrder, readOrder, readOrders } from './orders'
import { removeExpired } from './sandbox'
import { enterAs, readVisitor, type Actor } from './users'
import { readVouchers } from './vouchers'
import { readWallet } from './wallet'

const hat = 'non-la-co-dan-tay'
const cup = 'coc-su-soc-vang-300-ml'
const chilli = 'ot-chi-thien-tuoi-300-g'
const home = { recipient: 'Trần Thị Mây', phone: '0123 456 789', line: '7 ngõ Chợ Mây, phường Thuận Hóa', province: 'Huế' }
const twoShops = { subtotalVnd: 316_000, discountVnd: 0, shippingVnd: 15_000, totalVnd: 331_000 }
const orderColumns = 'sandbox_id, checkout_id, shop_id, payment_status, subtotal_vnd, discount_vnd, shipping_vnd, total_vnd, recipient, phone, address_line, province'

test('the mark of a page is the mark of what a press of its form orders: a code the page refused is not in it, because the form does not send it; a code it applied is', () => {
  const bill = { shops: [], subtotalVnd: 110_000, discountVnd: 0, shippingVnd: 0, totalVnd: 110_000 }
  const refusedAs = (refused: 'ended' | 'unknown' | 'below-minimum', minSpendVnd?: number) => seenAs({ ...bill, voucher: { code: 'GIAM20K', refused, minSpendVnd } })
  expect([refusedAs('ended'), refusedAs('unknown'), refusedAs('below-minimum', 150_000)]).toEqual(Array(3).fill(seenAs(bill)))
  const applied = seenAs({ ...bill, discountVnd: 6_650, totalVnd: 103_350, voucher: { code: 'TET7', refused: undefined, minSpendVnd: undefined } })
  expect([applied === seenAs({ ...bill, discountVnd: 6_650, totalVnd: 103_350 }), applied === seenAs({ ...bill, discountVnd: 6_650, totalVnd: 103_350, voucher: { code: 'MAY10', refused: undefined, minSpendVnd: undefined } })]).toEqual([false, false])
})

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
    const { session } = await enterAs(undefined, role, `198.51.${Math.floor(++visitors / 250)}.${visitors % 250}`, database.db)
    const actor = session && (await readVisitor(session.tokenHash, database.db))?.actor
    if (!actor) throw new Error('no sandbox for the test')
    return actor
  }

  async function moreBuyers(sandboxId: string, count: number, wallet: number = walletVnd): Promise<Actor[]> {
    const made = await rows<{ id: string }>(sql`
      with made as (
        insert into users (sandbox_id, email, display_name, role, wallet_vnd)
        select ${sandboxId}::uuid, 'mua' || n || '-' || gen_random_uuid() || '@chomay.example', 'Người mua ' || n, 'buyer', ${wallet}::int from generate_series(1, ${count}::int) n
        returning sandbox_id, id, wallet_vnd),
      seeded as (insert into wallet_entries (sandbox_id, user_id, amount_vnd, reason) select sandbox_id, id, wallet_vnd, 'seed' from made where wallet_vnd > 0)
      select id from made`)
    return made.map(({ id }) => ({ sandboxId, userId: id, role: 'buyer', shopId: null }))
  }

  async function untilWaiting(asking: Client, held: number) {
    for (let asked = 0; asked < 400; asked++) {
      const waiting = await asking.query("select 1 from pg_stat_activity where datname = current_database() and wait_event_type = 'Lock'")
      if (waiting.rowCount === held) return
      await new Promise((resolve) => setTimeout(resolve, 25))
    }
  }

  async function holding<Answer>(statement: string, values: string[], meanwhile: (other: Client) => Promise<Answer>) {
    const other = new Client({ connectionString: database.url })
    await other.connect()
    try {
      await other.query('begin')
      await other.query(statement, values)
      return await meanwhile(other)
    } finally {
      await other.end()
    }
  }

  const placedBefore = (buyer: Actor, count: number) =>
    database.db.execute(sql`
      insert into checkouts (sandbox_id, buyer_id, idempotency_key, payment_method, subtotal_vnd, discount_vnd, shipping_vnd, total_vnd)
      select ${buyer.sandboxId}::uuid, ${buyer.userId}::uuid, gen_random_uuid(), 'cod', 1, 0, 0, 1 from generate_series(1, ${count}::int)`)

  async function heldUntilAllWait<Answer>(presses: (() => Promise<Answer>)[], written = 'checkouts') {
    const gate = new Client({ connectionString: database.url })
    await gate.connect()
    try {
      await gate.query('create function wait_at_the_gate() returns trigger language plpgsql as $$ begin perform pg_advisory_xact_lock_shared(14); return new; end $$')
      await gate.query(`create trigger held_at_the_gate before insert on ${written} for each row execute function wait_at_the_gate()`)
      await gate.query('select pg_advisory_lock(14)')
      const answers = Promise.allSettled(presses.map((press) => press()))
      await untilWaiting(gate, presses.length)
      await gate.query('select pg_advisory_unlock(14)')
      return (await answers).map((answer) => (answer.status === 'fulfilled' ? answer.value : { failed: String(answer.reason.cause ?? answer.reason) }))
    } finally {
      await gate.query(`drop trigger held_at_the_gate on ${written}`)
      await gate.query('drop function wait_at_the_gate()')
      await gate.end()
    }
  }

  async function withTwoShopsInTheCart(role = 'buyer', wallet?: number) {
    const entered = await enter(role)
    const buyer = wallet === undefined ? entered : (await moreBuyers(entered.sandboxId, 1, wallet))[0]
    expect([await add(buyer, hat, 2), await add(buyer, chilli, 3), await add(buyer, cup)]).toEqual([{ quantity: 2 }, { quantity: 3 }, { quantity: 1 }])
    return buyer
  }

  async function code(sandboxId: string, name: string, changed = sql`active = true`) {
    await database.db.execute(sql`insert into vouchers (sandbox_id, code, kind, value, starts_at, ends_at, usage_limit) values (${sandboxId}, ${name}, 'percent', 10, now() - interval '1 day', now() + interval '1 day', 100)`)
    await database.db.execute(sql`update vouchers set ${changed} where sandbox_id = ${sandboxId} and code = ${name}`)
  }
  const ledgerOf = (actor: Actor) => readWallet(actor, database.db).then((wallet) => ({ balanceVnd: wallet.balanceVnd, entries: wallet.entries.map((entry) => [entry.reason, entry.amountVnd]) }))
  const sumsHold = () =>
    rows<{ wrong: number }>(sql`
      select (select count(*) from orders o where subtotal_vnd <> (select sum(line_total_vnd) from order_items i where i.sandbox_id = o.sandbox_id and i.order_id = o.id))
        + (select count(*) from checkouts c where (subtotal_vnd, discount_vnd, shipping_vnd, total_vnd) <> (select sum(subtotal_vnd), sum(discount_vnd), sum(shipping_vnd), sum(total_vnd) from orders o where o.sandbox_id = c.sandbox_id and o.checkout_id = c.id))
        + (select count(*) from users u where wallet_vnd <> (select coalesce(sum(amount_vnd), 0) from wallet_entries e where e.sandbox_id = u.sandbox_id and e.user_id = u.id)) as wrong`)

  beforeAll(async () => {
    database = await migratedDatabase()
    await writeTemplate(database.url, templateWithoutHistory)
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
    const shown = await readCheckout(buyer, {}, database.db)
    expect(shown).toMatchObject({ ...twoShops, shops: [{ shop: 'may-tre-la', subtotalVnd: 259_000, shippingVnd: 0, totalVnd: 259_000 }, { shop: 'vuon-cao-nguyen', subtotalVnd: 57_000, shippingVnd: 15_000, totalVnd: 72_000 }] })
    const before = await stockOf(buyer.sandboxId, cup, hat, chilli)
    const key = randomUUID()
    const { checkout } = await order(buyer, { key })
    expect(checkout).toEqual({ id: expect.any(String), paymentMethod: 'wallet', totalVnd: twoShops.totalVnd })
    const { orders } = await readOrders(buyer, { checkout: checkout?.id }, database.db)
    expect(orders.map(({ shop, status, paymentStatus, subtotalVnd, discountVnd, shippingVnd, totalVnd }) => ({ shop, status, paymentStatus, subtotalVnd, discountVnd, shippingVnd, totalVnd }))).toEqual(
      shown.shops.map(({ shop, subtotalVnd, discountVnd, shippingVnd, totalVnd }) => ({ shop, status: 'pending', paymentStatus: 'paid', subtotalVnd, discountVnd, shippingVnd, totalVnd })),
    )
    expect(orders.map((placed) => placed.items.map(({ id, ...item }) => [typeof id, item]))).toEqual(shown.shops.map((shop) => shop.lines.toSorted((a, b) => a.title.localeCompare(b.title, 'vi')).map((line) => ['string', line])))
    expect(orders[0]).toMatchObject({ recipient: home.recipient, phone: home.phone, addressLine: home.line, province: home.province, paymentMethod: 'wallet' })
    expect(orders[0].items).toEqual([
      { id: expect.any(String), slug: cup, title: 'Cốc sứ sọc vàng 300 ml', titleEn: expect.any(String), unitPriceVnd: 69_000, quantity: 1, lineTotalVnd: 69_000, photo: expect.any(String), alt: expect.any(String) },
      { id: expect.any(String), slug: hat, title: 'Nón lá cọ đan tay', titleEn: expect.any(String), unitPriceVnd: 95_000, quantity: 2, lineTotalVnd: 190_000, photo: 'non-la', alt: expect.any(String) },
    ])
    expect(await stockOf(buyer.sandboxId, cup, hat, chilli)).toEqual(before.map(({ slug, stock }) => ({ slug, stock: stock - { [cup]: 1, [hat]: 2, [chilli]: 3 }[slug]! })))
    expect(await readWallet(buyer, database.db)).toEqual({
      balanceVnd: walletVnd - twoShops.totalVnd,
      entries: [{ amountVnd: -twoShops.totalVnd, reason: 'payment', checkoutId: checkout?.id, orderId: null, at: expect.any(Date) }, { amountVnd: walletVnd, reason: 'seed', checkoutId: null, orderId: null, at: expect.any(Date) }],
    })
    expect(await readAddress(buyer, database.db)).toEqual({ address: home })
    expect(await readCheckout(buyer, {}, database.db)).toEqual({ shops: [], blocked: 'empty' })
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
    const buyer = await withTwoShopsInTheCart('buyer', 0)
    const { checkout } = await order(buyer, { payment: 'cod' })
    expect(checkout).toMatchObject({ paymentMethod: 'cod', totalVnd: twoShops.totalVnd })
    const { orders } = await readOrders(buyer, {}, database.db)
    expect(orders.map((placed) => [placed.paymentMethod, placed.paymentStatus])).toEqual([['cod', 'unpaid'], ['cod', 'unpaid']])
    expect(await readWallet(buyer, database.db)).toEqual({ balanceVnd: 0, entries: [] })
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

  test('six buyers whose carts hold the same products, put in in opposite order, all get their order, and the stock falls by exactly what they bought', async () => {
    const first = await enter()
    const buyers = [first, ...(await moreBuyers(first.sandboxId, checkoutsPerSandbox - 1))]
    for (const [index, buyer] of buyers.entries()) for (const slug of index % 2 ? [hat, cup, chilli] : [chilli, cup, hat]) await add(buyer, slug)
    const before = await stockOf(first.sandboxId, cup, hat, chilli)
    const answers = await Promise.all(buyers.map((buyer, index) => order(buyer, { payment: index % 2 ? 'cod' : 'wallet' })))
    expect(answers.map((answer) => answer.checkout?.totalVnd)).toEqual(Array(6).fill(164_000 + 34_000))
    expect(await stockOf(first.sandboxId, cup, hat, chilli)).toEqual(before.map(({ slug, stock }) => ({ slug, stock: stock - 6 })))
    expect(await rows(sql`select count(*)::int as orders, count(distinct checkout_id)::int as checkouts from orders where sandbox_id = ${first.sandboxId}`)).toEqual([{ orders: 12, checkouts: 6 }])
  })

  test('a key that was used before answers with the first result and orders nothing twice, also when it is pressed twice at the same moment', async () => {
    const buyer = await withTwoShopsInTheCart()
    const key = randomUUID()
    const [once, twice] = (await heldUntilAllWait([() => order(buyer, { key }), () => order(buyer, { key })])) as Awaited<ReturnType<typeof order>>[]
    expect(once.checkout).toEqual({ id: expect.any(String), paymentMethod: 'wallet', totalVnd: twoShops.totalVnd })
    expect(twice).toEqual(once)
    const written = await everyRow(buyer.sandboxId)
    expect(await order(buyer, { key, payment: 'cod', address: { ...home, recipient: 'Người khác' } })).toEqual(once)
    expect(await everyRow(buyer.sandboxId)).toEqual(written)
    expect(await rows(sql`select count(*)::int as checkouts, (select count(*)::int from orders) as orders, (select wallet_vnd from users where sandbox_id = ${buyer.sandboxId} and id = ${buyer.userId}) as wallet from checkouts`)).toEqual([{ checkouts: 1, orders: 2, wallet: walletVnd - twoShops.totalVnd }])
  })

  test('a key that was used, pressed again after the cart was filled again, is told its order was already placed: the new cart is not ordered and no confirmation is shown for it', async () => {
    const buyer = await withTwoShopsInTheCart()
    const key = randomUUID()
    const first = await order(buyer, { key })
    await add(buyer, hat, 2)
    await add(buyer, chilli, 3)
    await add(buyer, cup)
    const written = await everyRow(buyer.sandboxId)
    expect(await order(buyer, { key })).toEqual({ refused: 'placed' })
    expect(await everyRow(buyer.sandboxId)).toEqual(written)
    expect(await order(buyer)).toMatchObject({ checkout: { totalVnd: twoShops.totalVnd } })
    expect(await order(buyer, { key })).toEqual(first)
  })

  test('a press that carries the mark of the bill its page showed orders that bill and no other: a cart changed since is refused as changed inside the transaction, and nothing is written', async () => {
    const buyer = await withTwoShopsInTheCart()
    const mark = async () => seenAs((await readCheckout(buyer, {}, database.db)) as Parameters<typeof seenAs>[0])
    const shownFirst = await mark()
    await add(buyer, hat)
    const shownAfterTheAdd = await mark()
    await database.db.execute(sql`update products set price_vnd = 20000, deal_price_vnd = null where sandbox_id = ${buyer.sandboxId} and slug = ${chilli}`)
    const before = await everyRow()
    for (const seen of [shownFirst, shownAfterTheAdd, '', 'x'.repeat(64)]) expect(await order(buyer, { seen }), seen).toEqual({ refused: 'changed' })
    expect(await order(buyer, { seen: 'x'.repeat(65) })).toEqual({ refused: 'invalid', fields: ['seen'] })
    expect(await everyRow()).toEqual(before)
    expect(await order(buyer, { seen: await mark() })).toHaveProperty('checkout')
    expect(await rows(sql`select subtotal_vnd from checkouts`)).toEqual([{ subtotal_vnd: twoShops.subtotalVnd + 95_000 + 3_000 }])
  })

  test('a sandbox places 6 checkouts in its life and no more, the ones of the history it started with not among them: two of its buyers racing for the last place get one, the other is told and nothing of theirs is written, and a key used before still answers', async () => {
    const buyer = await withTwoShopsInTheCart()
    const [neighbour] = await moreBuyers(buyer.sandboxId, 1)
    await add(neighbour, hat)
    const key = randomUUID()
    const first = await order(buyer, { key })
    await add(buyer, cup)
    await placedBefore(buyer, checkoutsPerSandbox - 2)
    const answers = await heldUntilAllWait([() => order(buyer, { payment: 'cod' }), () => order(neighbour, { payment: 'cod' })])
    expect(answers.map((answer) => ('failed' in answer ? answer.failed : (answer.refused ?? 'ordered'))).toSorted()).toEqual(['ordered', 'spent'])
    expect(checkoutsPerSandbox).toBe(6)
    expect(await rows(sql`select count(*)::int as checkouts, (select count(*)::int from cart_items where sandbox_id = ${buyer.sandboxId}) as lines_left from checkouts`)).toEqual([{ checkouts: checkoutsPerSandbox, lines_left: 1 }])
    const before = await everyRow()
    expect([await order(buyer, { payment: 'cod' }), await order(neighbour, { payment: 'cod' })], 'counted before the cart is read or anything is written').toEqual([{ refused: 'spent' }, { refused: 'spent' }])
    expect(await everyRow()).toEqual(before)
    await database.db.execute(sql`delete from cart_items where sandbox_id = ${buyer.sandboxId}`)
    expect(await order(buyer, { key })).toEqual(first)
    const elsewhere = await withTwoShopsInTheCart()
    expect(await order(elsewhere)).toHaveProperty('checkout')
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
        expect((await readOrders(reader, { checkout: other.checkout?.id }, database.db)).orders).toEqual([])
    }
  })

  test('a cart that holds more different products than a cart may, however they got there, is refused whole, and nothing is written; with one fewer it is ordered', async () => {
    const buyer = await enter('buyer')
    await database.db.execute(sql`insert into cart_items (sandbox_id, user_id, product_id, quantity) select sandbox_id, ${buyer.userId}, id, 1 from products where sandbox_id = ${buyer.sandboxId} and status = 'active' order by id limit ${cartLines + 1}`)
    const before = await everyRow()
    expect([await order(buyer, { payment: 'cod' }), await readCheckout(buyer, {}, database.db)]).toEqual([{ refused: 'lines' }, { shops: [], blocked: 'lines' }])
    expect(await everyRow()).toEqual(before)
    await database.db.execute(sql`delete from cart_items where sandbox_id = ${buyer.sandboxId} and product_id = (select min(product_id::text)::uuid from cart_items where sandbox_id = ${buyer.sandboxId})`)
    expect(await order(buyer, { payment: 'cod' })).toHaveProperty('checkout')
  })

  test.each([
    ['a product its seller hid', (buyer: Actor) => sql`update products set status = 'hidden' where sandbox_id = ${buyer.sandboxId} and slug = ${cup}`, 'gone'],
    ['a product of a shop that is no longer open', (buyer: Actor) => sql`update shops set status = 'suspended' where sandbox_id = ${buyer.sandboxId} and slug = 'vuon-cao-nguyen'`, 'gone'],
    ['a product of the buyer\'s own shop', (buyer: Actor) => sql`update shops set owner_id = ${buyer.userId} where sandbox_id = ${buyer.sandboxId} and slug = 'may-tre-la'`, 'own'],
    ['more of a product than is left', (buyer: Actor) => sql`update products set stock = 1 where sandbox_id = ${buyer.sandboxId} and slug = ${hat}`, 'soldOut'],
    ['a wallet one đồng short', () => sql`select 1`, 'wallet', twoShops.totalVnd - 1],
    ['a buyer who was suspended', (buyer: Actor) => sql`update users set status = 'suspended' where sandbox_id = ${buyer.sandboxId} and id = ${buyer.userId}`, 'nobody'],
    ['a sandbox that has expired', (buyer: Actor) => sql`update sandboxes set expires_at = now() - interval '1 second' where id = ${buyer.sandboxId}`, 'nobody'],
  ] as const)('a checkout with %s is refused, and nothing is written', async (_, change, why, wallet?: number) => {
    const buyer = await withTwoShopsInTheCart('buyer', wallet)
    await database.db.execute(change(buyer))
    const before = await everyRow()
    expect(await order(buyer)).toEqual({ refused: why })
    expect(await everyRow()).toEqual(before)
    expect(before.filter((row) => row.held === 'cart_items')).toHaveLength(3)
  })

  test('a wallet that holds exactly the total pays it and is left with nothing', async () => {
    const buyer = await withTwoShopsInTheCart('buyer', twoShops.totalVnd)
    expect(await order(buyer)).toHaveProperty('checkout')
    expect(await readWallet(buyer, database.db)).toMatchObject({ balanceVnd: 0 })
  })

  test('nobody, an admin, an actor who names the template and a buyer with an empty cart order nothing', async () => {
    const [buyer, admin, empty] = [await withTwoShopsInTheCart(), await enter('admin'), await enter()]
    await database.db.execute(sql`insert into cart_items (sandbox_id, user_id, product_id, quantity) select ${templateId}::uuid, user_id, product_id, quantity from cart_items where sandbox_id = ${buyer.sandboxId}`)
    const before = await everyRow()
    for (const [actor, why] of [[undefined, 'nobody'], [admin, 'role'], [{ ...buyer, sandboxId: templateId }, 'nobody'], [empty, 'empty']] as const) {
      expect(await order(actor), why).toEqual({ refused: why })
      expect((await readCheckout(actor, {}, database.db)).shops, why).toEqual([])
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
      expect([await order(buyer, { payment: 'cod' }), await readCheckout(buyer, {}, database.db)], String(tooMuch)).toEqual([{ refused: 'amount' }, { shops: [], blocked: 'amount' }])
      expect(await everyRow()).toEqual(before)
    }
    await priced(hat, 2_147_388_647)
    expect(await order(buyer, { payment: 'cod' })).toMatchObject({ checkout: { totalVnd: 2_147_483_647 } })
  })

  test('the 21st checkout of an hour in one sandbox is refused, a key used before still answers, and another sandbox still orders', async () => {
    const [buyer, elsewhere] = [await withTwoShopsInTheCart(), await withTwoShopsInTheCart()]
    const key = randomUUID()
    const first = await order(buyer, { key })
    await database.db.execute(sql`update rate_limits set count = ${limits.checkout.max} where key = ${`checkout:${buyer.sandboxId}`}`)
    expect(await order(buyer, { key })).toEqual(first)
    await add(buyer, hat)
    expect(await order(buyer)).toEqual({ refused: 'limit' })
    expect(await order(elsewhere)).toHaveProperty('checkout')
    expect(await rows(sql`select count(*)::int as checkouts from checkouts`)).toEqual([{ checkouts: 2 }])
  })

  test('a code takes 10 % off a checkout of two shops up to its cap: each order carries its share, the shares add up to the discount, and the wallet pays what the page showed', async () => {
    const buyer = await withTwoShopsInTheCart()
    const shown = await readCheckout(buyer, { code: ' may10 ' }, database.db)
    expect(shown).toMatchObject({ voucher: { code: 'MAY10' }, subtotalVnd: 316_000, discountVnd: 30_000, shippingVnd: 15_000, totalVnd: 301_000, shops: [{ discountVnd: 24_589, totalVnd: 234_411 }, { discountVnd: 5_411, totalVnd: 66_589 }] })
    expect((await readVouchers(buyer, database.db)).vouchers.map((each) => each.code)).toEqual(['GIAM20K', 'MAY10', 'TET7'])
    const { checkout } = await order(buyer, { code: 'May10', seen: seenAs(shown as Parameters<typeof seenAs>[0]) })
    expect(checkout).toMatchObject({ totalVnd: 301_000 })
    const { orders } = await readOrders(buyer, { checkout: checkout?.id }, database.db)
    expect(orders.map((each) => [each.code, each.subtotalVnd, each.discountVnd, each.shippingVnd, each.totalVnd])).toEqual([['MAY10', 259_000, 24_589, 0, 234_411], ['MAY10', 57_000, 5_411, 15_000, 66_589]])
    expect(await rows(sql`
      select c.discount_vnd, c.total_vnd, v.code, v.used_count, (select count(*)::int from voucher_redemptions r where r.sandbox_id = c.sandbox_id and r.voucher_id = v.id and r.user_id = c.buyer_id and r.checkout_id = c.id) as redeemed
      from checkouts c join vouchers v on v.sandbox_id = c.sandbox_id and v.id = c.voucher_id`)).toEqual([{ discount_vnd: 30_000, total_vnd: 301_000, code: 'MAY10', used_count: 1, redeemed: 1 }])
    expect(await ledgerOf(buyer)).toEqual({ balanceVnd: walletVnd - 301_000, entries: [['payment', -301_000], ['seed', walletVnd]] })
    expect((await readVouchers(buyer, database.db)).vouchers.map((each) => each.code)).toEqual(['GIAM20K', 'TET7'])
    expect(await sumsHold()).toEqual([{ wrong: '0' }])
    expect(await rows(sql`select used_count from vouchers where sandbox_id = ${templateId} and code = 'MAY10'`)).toEqual([{ used_count: 0 }])
  })

  test.each([
    ['inactive', 'a code that is switched off', sql`active = false`],
    ['not-started', 'a code that has not started', sql`starts_at = now() + interval '1 hour'`],
    ['ended', 'a code that ended a second ago', sql`starts_at = now() - interval '2 days', ends_at = now() - interval '1 second'`],
    ['used-up', 'a code with no use left', sql`usage_limit = 3, used_count = 3`],
    ['below-minimum', 'a cart one đồng under the minimum spend', sql`min_spend_vnd = 316001`],
    ['already-used', 'a code this buyer has used', sql`value = 1`],
    ['unknown', 'a code that only another sandbox has', undefined],
  ] as const)('%s: %s is refused with its reason, takes nothing off, and a press with it orders nothing', async (why, _, changed) => {
    const [buyer, elsewhere] = [await withTwoShopsInTheCart(), await enter()]
    await code(changed ? buyer.sandboxId : elsewhere.sandboxId, 'THUMA', changed)
    if (why === 'already-used') {
      expect(await order(buyer, { code: 'THUMA' })).toHaveProperty('checkout')
      for (const [slug, quantity] of [[hat, 2], [chilli, 3], [cup, 1]] as const) await add(buyer, slug, quantity)
    }
    const shown = await readCheckout(buyer, { code: 'thuma' }, database.db)
    expect(shown).toMatchObject({ ...twoShops, voucher: { code: 'THUMA', refused: why, minSpendVnd: why === 'below-minimum' ? 316_001 : undefined } })
    if (why === 'unknown') expect({ ...shown, voucher: undefined }).toEqual({ ...(await readCheckout(buyer, { code: 'KHONGCO' }, database.db)), voucher: undefined })
    const before = await everyRow()
    expect(await order(buyer, { code: 'THUMA' })).toEqual({ refused: 'voucher' })
    expect(await order(buyer, { code: 'THUMA', seen: seenAs(shown as Parameters<typeof seenAs>[0]) })).toEqual({ refused: 'voucher' })
    expect(await everyRow()).toEqual(before)
    expect(await readCheckout(elsewhere, { code: 'THUMA' }, database.db)).toMatchObject({ blocked: 'empty' })
    expect(await order(buyer, { seen: seenAs(shown as Parameters<typeof seenAs>[0]) }), 'the press of that page, as its form sends it: the mark and no code').toMatchObject({ checkout: { totalVnd: twoShops.totalVnd } })
  })

  test.each([[''], [' '], ['ab'], ['a'.repeat(21)], ['a'.repeat(5_000)], ["MAY10' or '1'='1"], ['MAY10\u0000'], ['MÂY10'], ['may-10'], [['MAY10']], [{ code: 'MAY10' }], [10], [null]])('a code typed as %j is no code: nothing is looked up by it and nothing is taken off', async (typed) => {
    const buyer = await withTwoShopsInTheCart()
    const shown = await readCheckout(buyer, { code: typed }, database.db)
    expect(shown).toMatchObject(twoShops)
    expect('voucher' in shown ? shown.voucher : 'no code typed').toEqual(typed === '' ? 'no code typed' : { code: undefined, refused: 'unknown', minSpendVnd: undefined })
    const before = await everyRow()
    expect(await order(buyer, { code: typed })).toEqual({ refused: 'invalid', fields: ['code'] })
    expect(await everyRow()).toEqual(before)
    expect(await order(buyer, { seen: seenAs(shown as Parameters<typeof seenAs>[0]) }), 'the press of that page, as its form sends it: the mark and no code').toMatchObject({ checkout: { totalVnd: twoShops.totalVnd } })
  })

  test('two buyers press with a code that has one use left, each held until both are in their transaction: one order takes it, the other is told and orders nothing, and the count never passes the limit', async () => {
    const buyer = await withTwoShopsInTheCart()
    const [neighbour] = await moreBuyers(buyer.sandboxId, 1)
    await add(neighbour, 'luoc-go-thi-cong')
    await code(buyer.sandboxId, 'MOTLUOT', sql`usage_limit = 5, used_count = 4`)
    const answers = await heldUntilAllWait([() => order(buyer, { code: 'MOTLUOT' }), () => order(neighbour, { code: 'MOTLUOT' })])
    expect(answers.map((answer) => ('failed' in answer ? answer.failed : (answer.refused ?? 'ordered'))).toSorted()).toEqual(['ordered', 'voucher'])
    expect(await rows(sql`
      select used_count, usage_limit, (select count(*)::int from voucher_redemptions) as redeemed, (select count(*)::int from checkouts) as checkouts, (select count(distinct user_id)::int from cart_items c where c.sandbox_id = vouchers.sandbox_id) as carts_left
      from vouchers where sandbox_id = ${buyer.sandboxId} and code = 'MOTLUOT'`)).toEqual([{ used_count: 5, usage_limit: 5, redeemed: 1, checkouts: 1, carts_left: 1 }])
    await expect(database.db.execute(sql`insert into voucher_redemptions (sandbox_id, voucher_id, user_id, checkout_id) select sandbox_id, voucher_id, user_id, checkout_id from voucher_redemptions`)).rejects.toMatchObject({ cause: { constraint: 'voucher_redemptions_once_per_buyer' } })
  })

  test('a code worth more than the cart brings a wallet order to 0 ₫: it is paid, the ledger gets no entry, and cancelling it returns the stock and moves no money', async () => {
    const buyer = await enter()
    await add(buyer, hat, 2)
    await code(buyer.sandboxId, 'TANG', sql`kind = 'fixed', value = 500000`)
    const [before] = await stockOf(buyer.sandboxId, hat)
    const { checkout } = await order(buyer, { code: 'TANG' })
    expect(checkout).toMatchObject({ paymentMethod: 'wallet', totalVnd: 0 })
    const { orders: [placed] } = await readOrders(buyer, {}, database.db)
    expect(placed).toMatchObject({ paymentStatus: 'paid', subtotalVnd: 190_000, discountVnd: 190_000, totalVnd: 0 })
    expect(await ledgerOf(buyer)).toEqual({ balanceVnd: walletVnd, entries: [['seed', walletVnd]] })
    expect(await cancelOrder(buyer, { id: placed.id }, database.db)).toEqual({ cancelled: placed.id })
    expect(await ledgerOf(buyer)).toEqual({ balanceVnd: walletVnd, entries: [['seed', walletVnd]] })
    expect(await stockOf(buyer.sandboxId, hat)).toEqual([before])
  })

  test('cancelling one order of a wallet checkout with a code puts its stock back and refunds what it cost, exactly once: the other order, the code and every sum stay as they were', async () => {
    const buyer = await withTwoShopsInTheCart()
    const before = await stockOf(buyer.sandboxId, cup, hat, chilli)
    await order(buyer, { code: 'MAY10' })
    const { orders: [fromTheFirstShop, other] } = await readOrders(buyer, {}, database.db)
    expect([fromTheFirstShop.cancellable, fromTheFirstShop.totalVnd, other.totalVnd]).toEqual([true, 234_411, 66_589])
    expect(await cancelOrder(buyer, { id: fromTheFirstShop.id }, database.db)).toEqual({ cancelled: fromTheFirstShop.id })
    expect(await stockOf(buyer.sandboxId, cup, hat, chilli)).toEqual(before.map(({ slug, stock }) => ({ slug, stock: slug === chilli ? stock - 3 : stock })))
    expect(await ledgerOf(buyer)).toEqual({ balanceVnd: walletVnd - 66_589, entries: [['refund', 234_411], ['payment', -301_000], ['seed', walletVnd]] })
    const { order: cancelled } = await readOrder(buyer, { id: fromTheFirstShop.id }, database.db)
    expect(cancelled).toMatchObject({ status: 'cancelled', paymentStatus: 'refunded', cancellable: false, code: 'MAY10', discountVnd: 24_589, totalVnd: 234_411 })
    expect(cancelled?.events.map((event) => [event.fromStatus, event.toStatus, event.actorRole])).toEqual([[null, 'pending', 'buyer'], ['pending', 'cancelled', 'buyer']])
    expect((await readOrder(buyer, { id: other.id }, database.db)).order).toMatchObject({ status: 'pending', paymentStatus: 'paid', cancellable: true, events: [{ toStatus: 'pending' }] })
    expect(await readOrders(buyer, {}, database.db)).toMatchObject({ counts: { pending: 1, cancelled: 1 } })
    expect((await readOrders(buyer, { status: 'cancelled' }, database.db)).orders.map((each) => each.id)).toEqual([fromTheFirstShop.id])
    const written = await everyRow()
    expect(await cancelOrder(buyer, { id: fromTheFirstShop.id }, database.db)).toEqual({ cancelled: fromTheFirstShop.id })
    expect(await everyRow()).toEqual(written)
    expect(await rows(sql`select used_count, (select count(*)::int from voucher_redemptions) as redeemed from vouchers where sandbox_id = ${buyer.sandboxId} and code = 'MAY10'`)).toEqual([{ used_count: 1, redeemed: 1 }])
    expect(await sumsHold()).toEqual([{ wrong: '0' }])
    await expect(database.db.execute(sql`insert into wallet_entries (sandbox_id, user_id, amount_vnd, reason, order_id) select sandbox_id, user_id, 1, 'refund', order_id from wallet_entries where reason = 'refund'`)).rejects.toMatchObject({ cause: { constraint: 'wallet_entries_one_refund_for_an_order' } })
  })

  test('cancelling an order that is paid on delivery puts its stock back and moves no money', async () => {
    const buyer = await withTwoShopsInTheCart()
    const before = await stockOf(buyer.sandboxId, cup, hat, chilli)
    await order(buyer, { payment: 'cod' })
    const { orders } = await readOrders(buyer, {}, database.db)
    for (const placed of orders) expect(await cancelOrder(buyer, { id: placed.id }, database.db)).toEqual({ cancelled: placed.id })
    expect(await stockOf(buyer.sandboxId, cup, hat, chilli)).toEqual(before)
    expect(await ledgerOf(buyer)).toEqual({ balanceVnd: walletVnd, entries: [['seed', walletVnd]] })
    expect((await readOrders(buyer, {}, database.db)).orders.map((each) => [each.status, each.paymentStatus])).toEqual([['cancelled', 'unpaid'], ['cancelled', 'unpaid']])
    expect(await sumsHold()).toEqual([{ wrong: '0' }])
  })

  test('two cancels of one order at the same moment, each held until both are in their transaction: the stock comes back once and the wallet is refunded once', async () => {
    const buyer = await enter()
    await add(buyer, hat, 2)
    const [before] = await stockOf(buyer.sandboxId, hat)
    await order(buyer)
    const { orders: [placed] } = await readOrders(buyer, {}, database.db)
    const cancel = () => cancelOrder(buyer, { id: placed.id }, database.db)
    expect(await heldUntilAllWait([cancel, cancel], 'order_events')).toEqual([{ cancelled: placed.id }, { cancelled: placed.id }])
    expect(await stockOf(buyer.sandboxId, hat)).toEqual([before])
    expect(await ledgerOf(buyer)).toEqual({ balanceVnd: walletVnd, entries: [['refund', 190_000], ['payment', -190_000], ['seed', walletVnd]] })
    expect(await rows(sql`select count(*)::int as moves from order_events where to_status = 'cancelled'`)).toEqual([{ moves: 1 }])
  })

  test.each([['confirmed', 'cancelled'], ['shipping', 'state'], ['delivered', 'state']] as const)('an order that is %s answers a cancel with "%s", and one that cannot be cancelled keeps its stock and its money', async (status, answer) => {
    const buyer = await withTwoShopsInTheCart()
    await order(buyer)
    await database.db.execute(sql`update orders set status = ${status} where sandbox_id = ${buyer.sandboxId}`)
    const { orders: [placed] } = await readOrders(buyer, {}, database.db)
    expect(placed.cancellable).toBe(answer === 'cancelled')
    const before = await everyRow()
    expect(await cancelOrder(buyer, { id: placed.id }, database.db)).toEqual(answer === 'cancelled' ? { cancelled: placed.id } : { refused: 'state' })
    if (answer === 'state') expect(await everyRow()).toEqual(before)
    else expect((await readOrder(buyer, { id: placed.id }, database.db)).order?.events.at(-1)).toMatchObject({ fromStatus: 'confirmed', toStatus: 'cancelled' })
  })

  test('a cancel that meets a seller marking the order as shipped waits for the order\'s row and is then refused: nothing comes back', async () => {
    const buyer = await withTwoShopsInTheCart()
    await order(buyer)
    const { orders: [placed] } = await readOrders(buyer, {}, database.db)
    const before = await stockOf(buyer.sandboxId, cup, hat, chilli)
    await holding("update orders set status = 'shipping' where id = $1", [placed.id], async (seller) => {
      const cancelling = cancelOrder(buyer, { id: placed.id }, database.db)
      await untilWaiting(seller, 1)
      await seller.query('commit')
      expect(await cancelling).toEqual({ refused: 'state' })
    })
    expect(await stockOf(buyer.sandboxId, cup, hat, chilli)).toEqual(before)
    expect(await ledgerOf(buyer)).toMatchObject({ balanceVnd: walletVnd - twoShops.totalVnd })
  })

  test('an order is read and cancelled by its own buyer only: to another buyer of the sandbox, to the same user id in another sandbox, to an admin and to nobody it is missing or refused, and stays as it was', async () => {
    const [mine, elsewhere, admin] = [await withTwoShopsInTheCart(), await withTwoShopsInTheCart(), await enter('admin')]
    const [neighbour] = await moreBuyers(mine.sandboxId, 1)
    await order(mine)
    await order(elsewhere)
    const { orders: [placed] } = await readOrders(mine, {}, database.db)
    const { orders: [theirs] } = await readOrders(elsewhere, {}, database.db)
    const before = await everyRow()
    const asked = [[neighbour, 'missing'], [elsewhere, 'missing'], [{ ...mine, sandboxId: elsewhere.sandboxId }, 'missing'], [{ ...mine, sandboxId: templateId }, 'nobody'], [{ ...admin, sandboxId: mine.sandboxId }, 'role'], [undefined, 'nobody']] as const
    for (const [actor, why] of asked) {
      expect(await cancelOrder(actor, { id: placed.id }, database.db), why).toEqual({ refused: why })
      expect(await readOrder(actor, { id: placed.id }, database.db), why).toEqual({ refused: why === 'nobody' && actor ? 'missing' : why })
    }
    expect(await cancelOrder(mine, { id: randomUUID() }, database.db)).toEqual({ refused: 'missing' })
    expect(await cancelOrder(mine, { id: theirs.id }, database.db)).toEqual({ refused: 'missing' })
    for (const id of [undefined, '', 'x', "1' or '1'='1", `${placed.id} `, [placed.id], { id: placed.id }, 7]) {
      expect(await cancelOrder(mine, { id }, database.db), String(id)).toEqual({ refused: 'invalid' })
      expect(await readOrder(mine, { id }, database.db), String(id)).toEqual({ refused: 'invalid' })
    }
    expect(await everyRow()).toEqual(before)
    const asThem = JSON.stringify(await asAnotherSandbox(database.db, elsewhere.sandboxId, () => Promise.all([readOrder(elsewhere, { id: theirs.id }, database.db), readVouchers(elsewhere, database.db)])))
    expect(asThem.split(strangersMark).length).toBeGreaterThan(8)
    expect(asThem).toContain(`MAY10${strangersMark}`)
    expect(JSON.stringify([await readOrder(mine, { id: placed.id }, database.db), await readVouchers(mine, database.db)])).not.toContain(strangersMark)
  })

  test('the order list shows ten orders to a page, newest first, and only the state asked for; a state or a page that is not one is refused', async () => {
    const buyer = await enter()
    for (let placed = 0; placed < 6; placed++) {
      await add(buyer, hat)
      await add(buyer, chilli)
      await order(buyer, { payment: 'cod' })
    }
    const all = await readOrders(buyer, {}, database.db)
    expect([all.orders.length, all.counts]).toEqual([10, { pending: 12 }])
    const second = await readOrders(buyer, { page: 2 }, database.db)
    expect(second.orders).toHaveLength(2)
    expect(new Set([...all.orders, ...second.orders].map((each) => each.id)).size).toBe(12)
    expect((await readOrders(buyer, { page: 3 }, database.db)).orders).toEqual([])
    await cancelOrder(buyer, { id: second.orders[1].id }, database.db)
    expect((await readOrders(buyer, { status: 'cancelled' }, database.db)).orders.map((each) => each.id)).toEqual([second.orders[1].id])
    expect((await readOrders(buyer, { status: 'pending', page: 2 }, database.db)).orders).toHaveLength(1)
    expect((await readOrders(buyer, { checkout: all.orders[0].checkoutId }, database.db)).orders).toHaveLength(2)
    for (const asked of [{ status: 'paid' }, { status: ['pending'] }, { page: 0 }, { page: 1.5 }, { page: '2' }, { page: 1_001 }, { page: Number.NaN }, { status: "pending' or true --" }])
      expect(await readOrders(buyer, asked, database.db), JSON.stringify(asked)).toEqual({ orders: [], counts: {}, refused: 'invalid' })
  })

  test('the 61st cancel of an hour in one sandbox is refused, and another sandbox still cancels', async () => {
    const [buyer, elsewhere] = [await withTwoShopsInTheCart(), await withTwoShopsInTheCart()]
    for (const each of [buyer, elsewhere]) await order(each)
    const { orders: [placed] } = await readOrders(buyer, {}, database.db)
    const { orders: [theirs] } = await readOrders(elsewhere, {}, database.db)
    expect(await cancelOrder(buyer, { id: 'x' }, database.db)).toEqual({ refused: 'invalid' })
    expect(await rows(sql`select key from rate_limits where key like 'cancel:%'`)).toEqual([])
    await database.db.execute(sql`insert into rate_limits (key, window_start, count) values (${`cancel:${buyer.sandboxId}`}, to_timestamp(floor(extract(epoch from now()) / 3600) * 3600), ${limits.cancel.max})`)
    expect(await cancelOrder(buyer, { id: placed.id }, database.db)).toEqual({ refused: 'limit' })
    expect(await cancelOrder(elsewhere, { id: theirs.id }, database.db)).toEqual({ cancelled: theirs.id })
    expect((await readOrder(buyer, { id: placed.id }, database.db)).order?.status).toBe('pending')
  })

  test('a checkout takes the sandbox\'s row for itself before it counts: behind a transaction that holds that row and places the sandbox\'s last checkout it waits, and is then refused as spent', async () => {
    const buyer = await withTwoShopsInTheCart()
    await placedBefore(buyer, checkoutsPerSandbox - 1)
    await holding('select 1 from sandboxes where id = $1 for no key update', [buyer.sandboxId], async (other) => {
      const pressing = order(buyer, { payment: 'cod' })
      await untilWaiting(other, 1)
      await other.query("insert into checkouts (sandbox_id, buyer_id, idempotency_key, payment_method, subtotal_vnd, discount_vnd, shipping_vnd, total_vnd) values ($1, $2, gen_random_uuid(), 'cod', 1, 0, 0, 1)", [buyer.sandboxId, buyer.userId])
      await other.query('commit')
      expect(await pressing).toEqual({ refused: 'spent' })
    })
    expect(await rows(sql`select count(*)::int as checkouts, (select count(*)::int from orders) as orders, (select count(*)::int from cart_items where sandbox_id = ${buyer.sandboxId}) as lines_left from checkouts`)).toEqual([{ checkouts: checkoutsPerSandbox, orders: 0, lines_left: 3 }])
  })

  test('a price that changes while a press waits for the buyer\'s row is not ordered: the press compares with its page only once it holds its locks, and is refused as changed', async () => {
    const buyer = await withTwoShopsInTheCart()
    const seen = seenAs((await readCheckout(buyer, {}, database.db)) as Parameters<typeof seenAs>[0])
    await holding('select 1 from users where sandbox_id = $1 and id = $2 for no key update', [buyer.sandboxId, buyer.userId], async (other) => {
      const pressing = order(buyer, { seen })
      await untilWaiting(other, 1)
      await database.db.execute(sql`update products set price_vnd = price_vnd + 1000 where sandbox_id = ${buyer.sandboxId} and slug = ${hat}`)
      await other.query('commit')
      expect(await pressing).toEqual({ refused: 'changed' })
    })
    expect(await rows(sql`select count(*)::int as checkouts from checkouts`)).toEqual([{ checkouts: 0 }])
    expect(await order(buyer, { seen: seenAs((await readCheckout(buyer, {}, database.db)) as Parameters<typeof seenAs>[0]) })).toMatchObject({ checkout: { totalVnd: twoShops.totalVnd + 2_000 } })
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
    ['a payment that adds to the wallet', sql`insert into wallet_entries (sandbox_id, user_id, amount_vnd, reason, checkout_id) select sandbox_id, user_id, 1, 'payment', checkout_id from wallet_entries where reason = 'payment'`, 'wallet_entries_reason_matches_what_it_moves'],
    ['a payment that belongs to no checkout', sql`insert into wallet_entries (sandbox_id, user_id, amount_vnd, reason) select sandbox_id, user_id, -1, 'payment' from wallet_entries where reason = 'payment'`, 'wallet_entries_reason_matches_what_it_moves'],
    ['a ledger entry that is changed', sql`update wallet_entries set amount_vnd = amount_vnd - 1 where reason = 'payment'`, 'wallet_entries_only_added'],
    ['a ledger entry that is removed', sql`delete from wallet_entries where reason = 'payment'`, 'wallet_entries_only_added'],
    ['a wallet that holds more than its entries add up to', sql`update users set wallet_vnd = wallet_vnd + 1 where is_demo and role = 'buyer' and sandbox_id <> ${templateId}`, 'users_wallet_is_its_entries'],
    ['a user made with a wallet and no entry behind it', sql`insert into users (sandbox_id, email, display_name, role, wallet_vnd) select sandbox_id, 'giau@chomay.example', 'Giàu', 'buyer', 5 from users where is_demo and role = 'buyer' and sandbox_id <> ${templateId}`, 'users_wallet_is_its_entries'],
    ['an entry that the wallet does not hold', sql`insert into wallet_entries (sandbox_id, user_id, amount_vnd, reason) select sandbox_id, id, 5, 'seed' from users where is_demo and role = 'buyer' and sandbox_id <> ${templateId}`, 'users_wallet_is_its_entries'],
    ['an order whose amounts are changed, though its own sum still holds', sql`update orders set subtotal_vnd = subtotal_vnd + 1, total_vnd = total_vnd + 1`, 'orders_stay_as_placed'],
    ['a checkout whose amounts are changed, though its own sum still holds', sql`update checkouts set shipping_vnd = shipping_vnd + 1, total_vnd = total_vnd + 1`, 'checkouts_stay_as_placed'],
    ['a line whose price is changed together with its total', sql`update order_items set unit_price_vnd = unit_price_vnd + 1, line_total_vnd = (unit_price_vnd + 1) * quantity`, 'order_items_stay_as_placed'],
    ['an order that is not the sum of its lines', sql`
      with placed as (insert into checkouts (sandbox_id, buyer_id, idempotency_key, payment_method, subtotal_vnd, discount_vnd, shipping_vnd, total_vnd) select sandbox_id, buyer_id, gen_random_uuid(), 'cod', 5, 0, 0, 5 from checkouts limit 1 returning sandbox_id, id)
      insert into orders (${sql.raw(orderColumns)}) select placed.sandbox_id, placed.id, o.shop_id, 'unpaid', 5, 0, 0, 5, 'a', '0', 'a', 'Huế' from placed join orders o using (sandbox_id) limit 1`, 'orders_subtotal_is_its_lines'],
    ['a checkout that is not the sum of its orders', sql`
      with added as (insert into orders (${sql.raw(orderColumns)}) select o.sandbox_id, o.checkout_id, s.id, 'unpaid', 1000, 0, 15000, 16000, 'a', '0', 'a', 'Huế' from orders o join shops s on s.sandbox_id = o.sandbox_id and s.slug = 'huong-moc' limit 1 returning sandbox_id, id)
      insert into order_items (sandbox_id, order_id, product_id, title, unit_price_vnd, quantity, line_total_vnd) select added.sandbox_id, added.id, p.id, 'a', 1000, 1, 1000 from added join products p using (sandbox_id) limit 1`, 'checkouts_sums_are_its_orders'],
    ['a code used more often than its limit', sql`update vouchers set used_count = usage_limit + 1`, 'vouchers_used_within_the_limit'],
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
      Promise.all([readOrders(actor, {}, database.db), readWallet(actor, database.db), readAddress(actor, database.db), readCheckout(actor, {}, database.db)])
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
    expect(await readOrders(mine, { checkout: ordered.theirs.checkout?.id }, database.db)).toEqual({ orders: [], counts: { pending: 2 } })
    expect(await readOrders(mine, { checkout: "x' or true --" }, database.db)).toEqual({ orders: [], counts: {}, refused: 'invalid' })
    const [neighbour] = await moreBuyers(mine.sandboxId, 1)
    expect(await reads(neighbour)).toEqual([{ orders: [], counts: {} }, { balanceVnd: walletVnd, entries: [expect.objectContaining({ reason: 'seed' })] }, { address: undefined }, { shops: [], blocked: 'empty' }])
  })

  test('a sandbox that ends takes its orders, lines, events, ledger, addresses, the code a checkout points at, its redemption and a refund with it, and nothing of another sandbox or of the template', async () => {
    const [gone, kept] = [await withTwoShopsInTheCart(), await withTwoShopsInTheCart()]
    await order(gone, { code: 'MAY10' })
    const { orders: [refunded] } = await readOrders(gone, {}, database.db)
    expect(await cancelOrder(gone, { id: refunded.id }, database.db)).toEqual({ cancelled: refunded.id })
    await order(kept, { payment: 'cod' })
    const before = { kept: await everyRow(kept.sandboxId), template: await everyRow(templateId) }
    expect(new Set((await everyRow(gone.sandboxId)).map((row) => row.held))).toEqual(
      new Set(['addresses', 'audit_log', 'categories', 'checkouts', 'order_events', 'order_items', 'orders', 'product_images', 'products', 'sessions', 'shops', 'users', 'voucher_redemptions', 'vouchers', 'wallet_entries']),
    )
    await database.db.execute(sql`update sandboxes set expires_at = now() - interval '1 second' where id = ${gone.sandboxId}`)
    expect(await removeExpired(database.db)).toMatchObject({ sandboxes: 1 })
    expect(await everyRow(gone.sandboxId)).toEqual([])
    expect({ kept: await everyRow(kept.sandboxId), template: await everyRow(templateId) }).toEqual(before)
    expect(before.template.filter((row) => ['addresses', 'wallet_entries'].includes(row.held))).toHaveLength(4)
  })
})
