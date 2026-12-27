import { randomUUID } from 'node:crypto'
import { sql } from 'drizzle-orm'
import { Client } from 'pg'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test, vi } from 'vitest'
import { writeTemplate } from '../../../seed/run.mjs'
import { template, walletVnd, templateId } from '../../../seed/template.mjs'
import { orderStatuses, type OrderStatus } from '../../domain/states'
import { figuresThatDisagree, heldUntilAllWait, migratedDatabase, noDatabase } from '../db/testing'
import { addToCart } from './cart'
import { placeOrder } from './checkout'
import { adminActionsPerSandbox, checkoutsPerSandbox, limits, mostInStock } from './limits'
import { cancelOrder, countShopOrders, longestReason, moveOrder, ordersToAPage, readAllOrders, readOrder, readOrders, readShopOrder, readShopOrders } from './orders'
import { createSandbox } from './sandbox'
import type { Actor } from './users'

const hat = 'non-la-co-dan-tay'
const tea = 'hong-tra-bao-loc-200-g'
const home = { recipient: 'Trần Thị Mây', phone: '0123 456 789', line: '7 ngõ Chợ Mây, phường Thuận Hóa', province: 'Huế' }
const reason = 'Món này vừa hết hàng ở xưởng.'
const moves = ['confirmed', 'shipping', 'delivered', 'cancelled'] as const
const allowed = ['pending confirmed', 'confirmed shipping', 'shipping delivered', 'pending cancelled', 'confirmed cancelled']
const seededInTheDemoShop = template.orders.filter((order) => order.shop_id === template.shops[0].id).length

describe.skipIf(noDatabase)('the orders of a shop, in a database that holds the template', { timeout: 120_000 }, () => {
  let database: Awaited<ReturnType<typeof migratedDatabase>>
  let visitors = 0
  const rows = async <Row>(query: ReturnType<typeof sql>) => (await database.db.execute(query)).rows as Row[]
  const move = (actor: Actor | undefined, id: string, to: unknown, over: object = {}) => moveOrder(actor, { id, to, ...(to === 'cancelled' && { reason }), ...over }, database.db)
  const kept = async (sandboxId: string, id: string) =>
    (await rows<{ status: OrderStatus; payment_status: string; cancel_reason: string | null }>(sql`select status, payment_status, cancel_reason from orders where sandbox_id = ${sandboxId} and id = ${id}`))[0]
  const held = async (sandboxId: string, slug: string) => (await rows<{ stock: number; sold_count: number }>(sql`select stock, sold_count from products where sandbox_id = ${sandboxId} and slug = ${slug}`))[0]
  const wallet = async ({ sandboxId, userId }: Actor) =>
    (await rows<{ wallet_vnd: number; entries: number[] }>(sql`select wallet_vnd, array(select amount_vnd from wallet_entries e where e.sandbox_id = u.sandbox_id and e.user_id = u.id order by created_at, amount_vnd) as entries from users u where sandbox_id = ${sandboxId} and id = ${userId}`))[0]
  const events = (sandboxId: string, id: string) => rows<{ from_status: OrderStatus | null; to_status: OrderStatus; actor_role: string }>(sql`select from_status, to_status, actor_role from order_events where sandbox_id = ${sandboxId} and order_id = ${id} order by at, id`)
  const everyRow = (sandboxId: string) =>
    rows(sql`
      select 'orders' as held, to_jsonb(o)::text as kept from orders o where sandbox_id = ${sandboxId} union all select 'events', to_jsonb(e)::text from order_events e where sandbox_id = ${sandboxId}
      union all select 'products', to_jsonb(p)::text from products p where sandbox_id = ${sandboxId} union all select 'users', to_jsonb(u)::text from users u where sandbox_id = ${sandboxId}
      union all select 'ledger', to_jsonb(w)::text from wallet_entries w where sandbox_id = ${sandboxId} order by 1, 2`)

  async function market() {
    const made = await createSandbox(`198.51.${Math.floor(++visitors / 250)}.${visitors % 250}`, database.db)
    if ('refused' in made) throw new Error(`refused: ${made.refused}`)
    const who = (user: number, role: Actor['role'], shop?: number): Actor => ({ sandboxId: made.id, userId: template.users[user - 1].id, role, shopId: shop ? template.shops[shop - 1].id : null })
    return { sandboxId: made.id, buyer: who(1, 'buyer'), seller: who(2, 'seller', 1), admin: who(3, 'admin'), sellerB: who(4, 'seller', 2) }
  }

  async function ordered(buyer: Actor, payment: 'cod' | 'wallet' = 'cod', product = hat, over: object = {}) {
    expect(await addToCart(buyer, { product, quantity: 2 }, database.db)).toEqual({ quantity: 2 })
    const { checkout } = await placeOrder(buyer, { key: randomUUID(), payment, address: home, ...over }, database.db)
    const { orders } = await readOrders(buyer, { checkout: checkout?.id }, database.db)
    return orders[0]
  }

  const standing = (sandboxId: string, id: string, status: OrderStatus) => database.db.execute(sql`update orders set status = ${status} where sandbox_id = ${sandboxId} and id = ${id}`)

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

  test.each(orderStatuses.flatMap((from) => moves.map((to) => [from, to, allowed.includes(`${from} ${to}`) ? 'made' : 'refused as "state"'] as const)))(
    'an order that is %s, moved to %s by the seller of its shop, is %s, and a refused move changes no row',
    async (from, to, outcome) => {
      const { sandboxId, buyer, seller } = await market()
      const { id } = await ordered(buyer)
      await standing(sandboxId, id, from)
      const before = await everyRow(sandboxId)
      const answer = await move(seller, id, to)
      if (outcome !== 'made') return expect([answer, await everyRow(sandboxId)]).toEqual([{ refused: 'state' }, before])
      expect(answer).toEqual({ moved: to })
      expect(await kept(sandboxId, id)).toMatchObject({ status: to })
      expect((await events(sandboxId, id)).at(-1)).toEqual({ from_status: from, to_status: to, actor_role: 'seller' })
    },
  )

  test('a seller confirms, ships and delivers an order paid in cash: it is unpaid until it is delivered and paid from then, the wallet never moves, and its units are added to what the product has sold', async () => {
    const { sandboxId, buyer, seller } = await market()
    const { id } = await ordered(buyer)
    const before = { hat: await held(sandboxId, hat), wallet: await wallet(buyer) }
    for (const [to, paid] of [['confirmed', 'unpaid'], ['shipping', 'unpaid'], ['delivered', 'paid']] as const) {
      expect(await move(seller, id, to)).toEqual({ moved: to })
      expect(await kept(sandboxId, id)).toEqual({ status: to, payment_status: paid, cancel_reason: null })
    }
    expect(await events(sandboxId, id)).toEqual([
      { from_status: null, to_status: 'pending', actor_role: 'buyer' },
      { from_status: 'pending', to_status: 'confirmed', actor_role: 'seller' },
      { from_status: 'confirmed', to_status: 'shipping', actor_role: 'seller' },
      { from_status: 'shipping', to_status: 'delivered', actor_role: 'seller' },
    ])
    expect(await held(sandboxId, hat)).toEqual({ stock: before.hat.stock, sold_count: before.hat.sold_count + 2 })
    expect(await wallet(buyer)).toEqual(before.wallet)
    expect((await readOrder(buyer, { id }, database.db)).order).toMatchObject({ status: 'delivered', paymentStatus: 'paid', cancellable: false })
    expect((await figuresThatDisagree(database.db)).rows).toEqual([])
  })

  test('an order the demo wallet paid stays paid as it moves, and a move that was made once is refused the second time', async () => {
    const { sandboxId, buyer, seller } = await market()
    const { id } = await ordered(buyer, 'wallet')
    expect([await move(seller, id, 'confirmed'), await move(seller, id, 'confirmed')]).toEqual([{ moved: 'confirmed' }, { refused: 'state' }])
    expect([await move(seller, id, 'shipping'), await move(seller, id, 'delivered'), await move(seller, id, 'delivered')]).toEqual([{ moved: 'shipping' }, { moved: 'delivered' }, { refused: 'state' }])
    expect(await kept(sandboxId, id)).toMatchObject({ status: 'delivered', payment_status: 'paid' })
    expect((await wallet(buyer)).entries).toEqual([walletVnd, -190_000])
    expect(await events(sandboxId, id)).toHaveLength(4)
  })

  test('a seller cancels with a reason: the units go back into stock, never past the most a product holds, an order the wallet paid is refunded what it cost, its share of a code taken off, with one ledger entry, and the reason is kept as tidy plain text', async () => {
    const { sandboxId, buyer, seller } = await market()
    expect(await addToCart(buyer, { product: tea, quantity: 1 }, database.db)).toEqual({ quantity: 1 })
    const order = await ordered(buyer, 'wallet', hat, { code: 'MAY10' })
    expect(order).toMatchObject({ shop: 'may-tre-la', subtotalVnd: 190_000, discountVnd: 19_000, totalVnd: 171_000 })
    await database.db.execute(sql`update products set stock = ${mostInStock - 1}::int where sandbox_id = ${sandboxId} and slug = ${hat}`)
    const paid = await wallet(buyer)
    const typed = '  <b>Hết\u0000 hàng</b>\u202e\n\n rồi\u200b ạ  '
    expect(await move(seller, order.id, 'cancelled', { reason: typed })).toEqual({ moved: 'cancelled' })
    expect(await kept(sandboxId, order.id)).toEqual({ status: 'cancelled', payment_status: 'refunded', cancel_reason: '<b>Hết hàng</b> rồi ạ' })
    expect(await held(sandboxId, hat)).toMatchObject({ stock: mostInStock })
    expect(await wallet(buyer)).toEqual({ wallet_vnd: paid.wallet_vnd + 171_000, entries: [...paid.entries, 171_000] })
    expect((await events(sandboxId, order.id)).at(-1)).toEqual({ from_status: 'pending', to_status: 'cancelled', actor_role: 'seller' })
    expect([await move(seller, order.id, 'cancelled'), await cancelOrder(buyer, { id: order.id }, database.db)]).toEqual([{ refused: 'state' }, { cancelled: order.id }])
    expect((await wallet(buyer)).entries).toHaveLength(paid.entries.length + 1)
    expect((await readOrder(buyer, { id: order.id }, database.db)).order).toMatchObject({ status: 'cancelled', cancelReason: '<b>Hết hàng</b> rồi ạ' })
    expect(await rows(sql`select status from orders where sandbox_id = ${sandboxId} and checkout_id = ${order.checkoutId} and id <> ${order.id}`)).toEqual([{ status: 'pending' }])
  })

  test.each([
    ['ships', 'shipping', 'confirmed'],
    ['cancels', 'cancelled', 'pending'],
    ['confirms', 'confirmed', 'pending'],
  ] as const)('a seller who %s an order while its buyer cancels it, each held until both are in their transaction: one of the two is made, the other waits and is told, and stock and money move once at most', async (_, to, from) => {
    const { sandboxId, buyer, seller } = await market()
    const { id } = await ordered(buyer, 'wallet')
    await standing(sandboxId, id, from)
    const [stock, paid] = [(await held(sandboxId, hat)).stock, await wallet(buyer)]
    const [sold, cancelled] = await heldUntilAllWait<object>(database.url, [() => move(seller, id, to), () => cancelOrder(buyer, { id }, database.db)], 'order_events')
    const after = await kept(sandboxId, id)
    const moved = (await events(sandboxId, id)).slice(1)
    if (after.status === 'cancelled') {
      expect([await held(sandboxId, hat), await wallet(buyer)]).toMatchObject([{ stock: stock + 2 }, { wallet_vnd: paid.wallet_vnd + 190_000, entries: [...paid.entries, 190_000] }])
      expect(moved.filter((event) => event.to_status === 'cancelled')).toHaveLength(1)
    } else expect([after.status, await held(sandboxId, hat), await wallet(buyer)]).toMatchObject([to, { stock }, paid])
    expect([sold, cancelled].filter((answer) => 'failed' in answer)).toEqual([])
    const made = moved.map((event) => event.to_status)
    if (to === 'shipping') expect([sold, cancelled, made]).toEqual(after.status === 'shipping' ? [{ moved: 'shipping' }, { refused: 'state' }, ['shipping']] : [{ refused: 'state' }, { cancelled: id }, ['cancelled']])
    if (to === 'cancelled') expect([after.status, made, cancelled, [{ moved: 'cancelled' }, { refused: 'state' }]]).toEqual(['cancelled', ['cancelled'], { cancelled: id }, expect.arrayContaining([sold])])
    if (to === 'confirmed') expect([after.status, cancelled, sold, made]).toEqual(['cancelled', { cancelled: id }, ...(made.length === 2 ? [{ moved: 'confirmed' }, ['confirmed', 'cancelled']] : [{ refused: 'state' }, ['cancelled']])])
  })

  test('two moves of one order at the same moment, each held until both are in their transaction: one is made and the other is told the order had already moved', async () => {
    const { sandboxId, buyer, seller } = await market()
    const { id } = await ordered(buyer)
    const answers = await heldUntilAllWait(database.url, [() => move(seller, id, 'confirmed'), () => move(seller, id, 'confirmed')], 'order_events')
    expect(answers.toSorted((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b)))).toEqual([{ moved: 'confirmed' }, { refused: 'state' }])
    expect(await events(sandboxId, id)).toHaveLength(2)
    await standing(sandboxId, id, 'shipping')
    const sold = (await held(sandboxId, hat)).sold_count
    const twice = await heldUntilAllWait(database.url, [() => move(seller, id, 'delivered'), () => move(seller, id, 'delivered')], 'order_events')
    expect(twice.filter((answer) => 'moved' in answer)).toEqual([{ moved: 'delivered' }])
    expect((await held(sandboxId, hat)).sold_count).toBe(sold + 2)
  })

  test('a move that meets a cancel which is not yet committed waits for the order\'s row, then reads the order as it stands and is refused: a cancelled order is never moved on', async () => {
    const { sandboxId, buyer, seller } = await market()
    const { id } = await ordered(buyer)
    const cancelling = new Client({ connectionString: database.url })
    await cancelling.connect()
    try {
      await cancelling.query('begin')
      await cancelling.query("update orders set status = 'cancelled' where sandbox_id = $1 and id = $2", [sandboxId, id])
      const moving = move(seller, id, 'confirmed')
      for (let asked = 0; asked < 400 && (await rows(sql`select 1 from pg_stat_activity where datname = current_database() and wait_event_type = 'Lock'`)).length === 0; asked++) await new Promise((resolve) => setTimeout(resolve, 25))
      await cancelling.query('commit')
      expect(await moving).toEqual({ refused: 'state' })
    } finally {
      await cancelling.end()
    }
    expect([await kept(sandboxId, id), await events(sandboxId, id)]).toMatchObject([{ status: 'cancelled' }, [{ to_status: 'pending' }]])
  })

  test('an order is moved by the seller of its own shop only: to another seller, to its buyer, to an admin who does anything but cancel it, to an admin of another sandbox, to the same seller in another sandbox and to a seller who was suspended it is missing, to nobody refused, and it stays as it was', async () => {
    const { sandboxId, buyer, seller, sellerB, admin } = await market()
    const elsewhere = await market()
    const { id } = await ordered(buyer)
    const before = await everyRow(sandboxId)
    for (const to of moves) {
      expect([await move(sellerB, id, to), await move(buyer, id, to), await move(to === 'cancelled' ? elsewhere.admin : admin, id, to), await move(elsewhere.seller, id, to), await move(elsewhere.buyer, id, to)], to).toEqual(Array(5).fill({ refused: 'missing' }))
      expect(await move(undefined, id, to), to).toEqual({ refused: 'nobody' })
    }
    expect([await readShopOrder(sellerB, { id }, database.db), await readShopOrder(buyer, { id }, database.db), await readShopOrder(elsewhere.seller, { id }, database.db), await readShopOrder(undefined, { id }, database.db)]).toEqual([{ refused: 'missing' }, { refused: 'missing' }, { refused: 'missing' }, { refused: 'nobody' }])
    expect(await everyRow(sandboxId)).toEqual(before)
    await database.db.execute(sql`update users set status = 'suspended' where sandbox_id = ${sandboxId} and id = ${seller.userId}`)
    expect([await move(seller, id, 'confirmed'), await readShopOrder(seller, { id }, database.db), (await readShopOrders(seller, {}, database.db)).orders]).toEqual([{ refused: 'missing' }, { refused: 'missing' }, []])
    await database.db.execute(sql`update users set status = 'active' where sandbox_id = ${sandboxId} and id = ${seller.userId}`)
    await database.db.execute(sql`update sandboxes set expires_at = now() - interval '1 second' where id = ${sandboxId}`)
    expect(await move(seller, id, 'confirmed')).toEqual({ refused: 'missing' })
  })

  test.each([
    ['no reason', {}],
    ['a reason of spaces and marks that cannot be seen', { reason: ' \u200b\u202e\n ' }],
    [`a reason of ${longestReason + 1} characters`, { reason: 'ầ'.repeat(longestReason + 1) }],
    ['a reason that is no text', { reason: ['hết hàng'] }],
  ])('a cancel with %s is refused and names the reason, and nothing is written', async (_, over) => {
    const { sandboxId, buyer, seller } = await market()
    const { id } = await ordered(buyer)
    expect(await moveOrder(seller, { id, to: 'cancelled', ...over }, database.db)).toEqual({ refused: 'invalid', fields: ['reason'] })
    expect(await kept(sandboxId, id)).toEqual({ status: 'pending', payment_status: 'unpaid', cancel_reason: null })
  })

  test('a reason of exactly the longest length is kept whole, and the table itself refuses a longer one whoever writes it; a move that is not one, or names no order, is invalid', async () => {
    const { sandboxId, buyer, seller } = await market()
    const { id } = await ordered(buyer)
    expect(await move(seller, id, 'cancelled', { reason: 'ầ'.repeat(longestReason) })).toEqual({ moved: 'cancelled' })
    expect((await kept(sandboxId, id)).cancel_reason).toHaveLength(longestReason)
    await expect(database.db.execute(sql`update orders set cancel_reason = repeat('a', ${longestReason + 1}::int) where sandbox_id = ${sandboxId} and id = ${id}`)).rejects.toMatchObject({ cause: { constraint: 'orders_cancel_reason_within_its_bound' } })
    for (const typed of [{ id, to: 'pending' }, { id, to: 'refunded' }, { id }, { id: "x' or 1=1 --", to: 'confirmed' }, { id: [id], to: 'confirmed' }, null, 'confirmed'])
      expect(await moveOrder(seller, typed, database.db), JSON.stringify(typed)).toMatchObject({ refused: 'invalid' })
  })

  test('a seller reads the orders of their own shop only, ten to a page, newest first, by state, each with the moves the rules give its seller; another seller reads theirs', async () => {
    const { buyer, seller, sellerB } = await market()
    const mine = await readShopOrders(seller, {}, database.db)
    expect([mine.orders.length, Object.values(mine.counts).reduce((sum, each) => sum + each, 0)]).toEqual([ordersToAPage, seededInTheDemoShop])
    expect(mine.counts).toEqual({ pending: 2, confirmed: 1, shipping: 1, delivered: 6, cancelled: 1 })
    expect(await countShopOrders(seller, database.db)).toEqual({ counts: mine.counts, held: seededInTheDemoShop })
    for (const caller of [buyer, { ...seller, sandboxId: templateId }, { ...buyer, role: 'seller' as const }, undefined]) expect(await countShopOrders(caller, database.db), JSON.stringify(caller)).toEqual({ counts: {}, held: 0 })
    expect((await countShopOrders(sellerB, database.db)).held).toBe(template.orders.filter((order) => order.shop_id === template.shops[1].id).length)
    expect(new Set(mine.orders.map((order) => order.shop))).toEqual(new Set(['may-tre-la']))
    expect(mine.orders.slice(0, 4).map((order) => [order.status, order.moves])).toEqual([['pending', ['confirmed', 'cancelled']], ['pending', ['confirmed', 'cancelled']], ['confirmed', ['shipping', 'cancelled']], ['shipping', ['delivered']]])
    const placed = await ordered(buyer)
    const first = await readShopOrders(seller, { status: 'pending' }, database.db)
    expect(first.orders.map((order) => order.id)[0]).toBe(placed.id)
    expect(first.orders.every((order) => order.status === 'pending')).toBe(true)
    expect((await readShopOrders(seller, { page: 2 }, database.db)).orders).toHaveLength(seededInTheDemoShop + 1 - ordersToAPage)
    const theirs = await readShopOrders(sellerB, {}, database.db)
    expect([new Set(theirs.orders.map((order) => order.shop)), theirs.orders.some((order) => order.id === placed.id)]).toEqual([new Set(['vuon-cao-nguyen']), false])
    const found = await readShopOrder(seller, { id: placed.id }, database.db)
    expect(found.order).toMatchObject({ id: placed.id, recipient: home.recipient, moves: ['confirmed', 'cancelled'], events: [{ toStatus: 'pending', actorRole: 'buyer' }] })
    for (const typed of [{ status: 'sold' }, { page: 0 }, { page: 1.5 }, { page: 1_001 }, { status: ["pending' --"] }]) expect(await readShopOrders(seller, typed, database.db), JSON.stringify(typed)).toMatchObject({ orders: [], refused: 'invalid' })
    expect([await readShopOrders(buyer, {}, database.db), await readShopOrders(undefined, {}, database.db)]).toMatchObject([{ orders: [], refused: 'role' }, { orders: [], refused: 'nobody' }])
    expect([await readShopOrder(seller, { id: 'khong-co' }, database.db), await readShopOrder(seller, { id: randomUUID() }, database.db)]).toEqual([{ refused: 'invalid' }, { refused: 'missing' }])
  })

  test('the history a sandbox starts with takes none of the checkouts it may place: it places every one of them, and the next is refused as spent', async () => {
    const { sandboxId, buyer } = await market()
    expect(template.checkouts.length).toBeGreaterThan(checkoutsPerSandbox)
    await database.db.execute(sql`
      insert into checkouts (sandbox_id, buyer_id, idempotency_key, payment_method, subtotal_vnd, discount_vnd, shipping_vnd, total_vnd)
      select ${sandboxId}::uuid, ${buyer.userId}::uuid, gen_random_uuid(), 'cod', 1, 0, 0, 1 from generate_series(1, ${checkoutsPerSandbox - 1}::int)`)
    expect((await ordered(buyer)).status).toBe('pending')
    expect(await addToCart(buyer, { product: hat, quantity: 1 }, database.db)).toEqual({ quantity: 1 })
    expect(await placeOrder(buyer, { key: randomUUID(), payment: 'cod', address: home }, database.db)).toEqual({ refused: 'spent' })
  })

  test('the thirty-first seller change of a minute in one sandbox is refused, a move among them, and another sandbox still moves its orders', async () => {
    const [here, there] = [await market(), await market()]
    const [mine, theirs] = [await ordered(here.buyer), await ordered(there.buyer)]
    const [{ left }] = await rows<{ left: number }>(sql`select (60 - extract(second from now()))::float8 as left`)
    if (left < 20) await new Promise((resolve) => setTimeout(resolve, left * 1_000 + 250))
    expect(await move(here.seller, mine.id, 'confirmed')).toEqual({ moved: 'confirmed' })
    await database.db.execute(sql`update rate_limits set count = ${limits.seller.max} where key = ${`seller:${here.sandboxId}`}`)
    expect([await move(here.seller, mine.id, 'shipping'), await move(here.seller, mine.id, 'cancelled')]).toEqual([{ refused: 'limit' }, { refused: 'limit' }])
    expect(await move(there.seller, theirs.id, 'confirmed')).toEqual({ moved: 'confirmed' })
    expect(await kept(here.sandboxId, mine.id)).toMatchObject({ status: 'confirmed' })
  })

  const logged = (sandboxId: string) => rows<{ action: string; target_type: string; target_id: string; detail: string | null; actor_id: string }>(sql`select action, target_type, target_id, detail, actor_id from audit_log where sandbox_id = ${sandboxId} and id not in (select id from audit_log where sandbox_id = ${templateId}) order by at, id`)

  test.each(orderStatuses.map((from) => [from, ['pending', 'confirmed', 'shipping'].includes(from) ? 'made' : 'refused as "state"'] as const))(
    'an order that is %s, cancelled by an admin of its sandbox with a reason, is %s: made, its units are back in stock, the wallet is refunded once, the timeline says an admin did it and one line of the log names the order and the reason',
    async (from, outcome) => {
      const { sandboxId, buyer, admin } = await market()
      const order = await ordered(buyer, 'wallet')
      await standing(sandboxId, order.id, from)
      const [before, stocked, paid] = [await everyRow(sandboxId), await held(sandboxId, hat), await wallet(buyer)]
      const answer = await move(admin, order.id, 'cancelled')
      if (outcome !== 'made') {
        expect(answer).toEqual({ refused: 'state' })
        expect([await everyRow(sandboxId), await logged(sandboxId)]).toEqual([before, []])
        return
      }
      expect(answer).toEqual({ moved: 'cancelled' })
      expect(await kept(sandboxId, order.id)).toEqual({ status: 'cancelled', payment_status: 'refunded', cancel_reason: reason })
      expect(await held(sandboxId, hat)).toMatchObject({ stock: stocked.stock + 2 })
      expect(await wallet(buyer)).toEqual({ wallet_vnd: paid.wallet_vnd + order.totalVnd, entries: [...paid.entries, order.totalVnd] })
      expect((await events(sandboxId, order.id)).at(-1)).toEqual({ from_status: from, to_status: 'cancelled', actor_role: 'admin' })
      expect(await logged(sandboxId)).toEqual([{ action: 'order_cancelled', target_type: 'order', target_id: order.id, detail: reason, actor_id: admin.userId }])
      expect(await move(admin, order.id, 'cancelled')).toEqual({ refused: 'state' })
      expect([(await wallet(buyer)).entries.length, (await logged(sandboxId)).length]).toEqual([paid.entries.length + 1, 1])
      expect((await readOrder(buyer, { id: order.id }, database.db)).order).toMatchObject({ status: 'cancelled', cancelReason: reason })
      expect((await figuresThatDisagree(database.db)).rows).toEqual([])
    },
  )

  test('an admin and the buyer who cancel one order at the same moment, each held until both wait: the order is cancelled once, the units return once, the wallet is refunded once, and the log has a line only when the admin\'s was the one made', async () => {
    const { sandboxId, buyer, admin } = await market()
    const order = await ordered(buyer, 'wallet')
    const [stocked, paid] = [await held(sandboxId, hat), await wallet(buyer)]
    const answers = await heldUntilAllWait<object>(database.url, [() => move(admin, order.id, 'cancelled'), () => cancelOrder(buyer, { id: order.id }, database.db)], 'order_events')
    expect([{ moved: 'cancelled' }, { refused: 'state' }]).toContainEqual(answers[0])
    expect(answers[1]).toEqual({ cancelled: order.id })
    expect(await held(sandboxId, hat)).toMatchObject({ stock: stocked.stock + 2 })
    expect((await wallet(buyer)).entries).toEqual([...paid.entries, order.totalVnd])
    expect(await logged(sandboxId)).toHaveLength('moved' in answers[0] ? 1 : 0)
    expect((await events(sandboxId, order.id)).filter((event) => event.to_status === 'cancelled')).toHaveLength(1)
  })

  test('an admin reads every order of their own sandbox, whoever placed it and whichever shop it is from, ten to a page, the newest first, by state, each saying whether it may still be cancelled; a page past the last is the last, and what is no state is refused', async () => {
    const { sandboxId, buyer, admin } = await market()
    const elsewhere = await market()
    const first = await ordered(buyer)
    const second = await ordered(buyer, 'cod', tea)
    await standing(sandboxId, second.id, 'delivered')
    const held = template.orders.length + 2
    const all = await readAllOrders(admin, {}, database.db)
    expect(all).toMatchObject({ page: 1, pages: Math.ceil(held / ordersToAPage) })
    expect(orderStatuses.reduce((sum, state) => sum + (all.counts[state] ?? 0), 0)).toBe(held)
    expect(all.orders).toHaveLength(Math.min(held, ordersToAPage))
    expect(all.orders.slice(0, 2).map((order) => [order.id, order.status, order.cancellable, order.moves, order.shop, order.recipient])).toEqual([
      [second.id, 'delivered', false, [], second.shop, home.recipient],
      [first.id, 'pending', true, ['cancelled'], first.shop, home.recipient],
    ])
    expect(new Set(all.orders.map((order) => order.shop)).size).toBeGreaterThan(1)
    const delivered = await readAllOrders(admin, { status: 'delivered' }, database.db)
    expect([delivered.orders.every((order) => order.status === 'delivered'), delivered.orders[0].id, delivered.counts]).toEqual([true, second.id, all.counts])
    expect(await readAllOrders(admin, { page: 999 }, database.db)).toMatchObject({ page: all.pages, pages: all.pages })
    expect((await readAllOrders(admin, { page: all.pages }, database.db)).orders).toHaveLength(held - (all.pages - 1) * ordersToAPage)
    expect(await readAllOrders(admin, { status: 'returned' }, database.db)).toEqual({ orders: [], counts: {}, refused: 'missing', page: 1, pages: 1 })
    expect((await readAllOrders(elsewhere.admin, {}, database.db)).orders.map((order) => order.id)).not.toContain(first.id)
  })

  test('to every caller who does not administer this sandbox now, its orders are none and the cancel is missing, to nobody refused, and no row changes; past the lines a sandbox writes in its life and past the thirty admin changes of a minute the cancel is refused too', async () => {
    const { sandboxId, buyer, seller, sellerB, admin } = await market()
    const elsewhere = await market()
    const { id } = await ordered(buyer)
    const [{ id: suspended }] = await rows<{ id: string }>(sql`insert into users (sandbox_id, email, display_name, role, status) values (${sandboxId}, 'bi-khoa@chomay.example', 'Quản trị bị khóa', 'admin', 'suspended') returning id`)
    const before = await everyRow(sandboxId)
    for (const caller of [sellerB, elsewhere.admin, { ...admin, userId: suspended }, { ...admin, sandboxId: templateId }, { ...buyer, role: 'admin' as const }]) {
      expect(await move(caller, id, 'cancelled'), JSON.stringify(caller)).toEqual({ refused: 'missing' })
      if (caller !== elsewhere.admin) expect((await readAllOrders(caller, {}, database.db)).orders, JSON.stringify(caller)).toEqual([])
    }
    for (const caller of [buyer, seller, undefined]) expect(await readAllOrders(caller, {}, database.db)).toEqual({ orders: [], counts: {}, refused: 'missing', page: 1, pages: 1 })
    expect([await everyRow(sandboxId), await logged(sandboxId)]).toEqual([before, []])
    await database.db.execute(sql`insert into audit_log (sandbox_id, actor_id, action, target_type, target_id) select ${sandboxId}::uuid, ${admin.userId}, 'user_suspended', 'user', ${admin.userId} from generate_series(1, ${adminActionsPerSandbox}::int)`)
    expect(await move(admin, id, 'cancelled')).toEqual({ refused: 'spent' })
    await database.db.execute(sql`select pg_sleep(case when extract(second from now()) > 50 then 61 - extract(second from now()) else 0 end)`)
    await database.db.execute(sql`insert into rate_limits (key, window_start, count) values (${`admin:${sandboxId}`}, date_trunc('minute', now()), ${limits.admin.max}) on conflict (key, window_start) do update set count = excluded.count`)
    expect(await move(admin, id, 'cancelled')).toEqual({ refused: 'limit' })
    expect(await everyRow(sandboxId)).toEqual(before)
  })
})
