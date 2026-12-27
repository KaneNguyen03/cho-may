import { and, asc, count, desc, eq, inArray, sql, type SQL } from 'drizzle-orm'
import type { NodePgQueryResultHKT } from 'drizzle-orm/node-postgres'
import type { PgDatabase } from 'drizzle-orm/pg-core'
import { z } from 'zod'
import { dong } from '../../domain/money'
import { canTransition, orderStatuses, paymentStatus, type OrderStatus, type PaymentMethod, type PaymentStatus } from '../../domain/states'
import { getDb } from '../db/client'
import type * as schema from '../db/schema'
import { checkouts, orderEvents, orderItems, orders, productImages, products, reviews, sandboxes, shops, users, vouchers, walletEntries } from '../db/schema'
import { administering, record } from './audit'
import { shopping } from './cart'
import { lockedBuyer } from './checkout'
import { mostInStock, withinLimit } from './limits'
import { Refusal, unlessRefused } from './sandbox'
import { fieldsOf, line, selling } from './shops'
import type { Actor } from './users'

type Database = PgDatabase<NodePgQueryResultHKT, typeof schema>

export const ordersToAPage = 10
export type CancelRefusal = 'invalid' | 'nobody' | 'role' | 'limit' | 'missing' | 'state'
export type CancelAnswer = { cancelled?: string; refused?: CancelRefusal }

const asked = z.object({ checkout: z.uuid().optional(), status: z.enum(orderStatuses).optional(), page: z.number().int().min(1).max(1_000).optional() })
const one = z.object({ id: z.uuid() })
const none = <Why extends string>(refused: Why) => ({ orders: [], counts: {} as Partial<Record<OrderStatus, number>>, refused })

const ofItsCheckout = and(eq(checkouts.sandboxId, orders.sandboxId), eq(checkouts.id, orders.checkoutId))
const ofItsShop = and(eq(shops.sandboxId, orders.sandboxId), eq(shops.id, orders.shopId))
const placedBy = (actor: Actor) => and(eq(orders.sandboxId, actor.sandboxId), eq(checkouts.buyerId, actor.userId), shopping(actor))
const soldBy = (actor: Actor) => and(eq(orders.sandboxId, actor.sandboxId), eq(shops.ownerId, actor.userId), selling(actor))

async function ordersOf(db: Database, whose: SQL | undefined, part: 'buyer' | 'seller' | 'admin', which: SQL | undefined, page?: number) {
  const newestFirst = db.select({ id: orders.id }).from(orders).innerJoin(checkouts, ofItsCheckout).innerJoin(shops, ofItsShop).where(and(whose, which))
  const listed = page ? newestFirst.orderBy(desc(orders.createdAt), asc(orders.checkoutId), asc(orders.shopId)).limit(ordersToAPage).offset((page - 1) * ordersToAPage) : newestFirst
  const rows = await db
    .select({
      order: {
        id: orders.id,
        checkoutId: orders.checkoutId,
        shop: shops.slug,
        shopName: shops.name,
        status: orders.status,
        paymentMethod: checkouts.paymentMethod,
        paymentStatus: orders.paymentStatus,
        code: vouchers.code,
        subtotalVnd: orders.subtotalVnd,
        discountVnd: orders.discountVnd,
        shippingVnd: orders.shippingVnd,
        totalVnd: orders.totalVnd,
        recipient: orders.recipient,
        phone: orders.phone,
        addressLine: orders.addressLine,
        province: orders.province,
        cancelReason: orders.cancelReason,
        placedAt: orders.createdAt,
      },
      item: {
        id: orderItems.id,
        slug: products.slug,
        title: orderItems.title,
        titleEn: orderItems.titleEn,
        unitPriceVnd: orderItems.unitPriceVnd,
        quantity: orderItems.quantity,
        lineTotalVnd: orderItems.lineTotalVnd,
        photo: productImages.path,
        alt: productImages.alt,
      },
    })
    .from(orders)
    .innerJoin(checkouts, ofItsCheckout)
    .innerJoin(shops, ofItsShop)
    .innerJoin(orderItems, and(eq(orderItems.sandboxId, orders.sandboxId), eq(orderItems.orderId, orders.id)))
    .innerJoin(products, and(eq(products.sandboxId, orderItems.sandboxId), eq(products.id, orderItems.productId)))
    .leftJoin(vouchers, and(eq(vouchers.sandboxId, checkouts.sandboxId), eq(vouchers.id, checkouts.voucherId)))
    .leftJoin(
      productImages,
      and(eq(productImages.sandboxId, products.sandboxId), eq(productImages.productId, products.id), eq(productImages.position, 0)),
    )
    .where(and(whose, inArray(orders.id, listed)))
    .orderBy(desc(orders.createdAt), asc(orders.checkoutId), asc(shops.id), asc(orderItems.title), asc(orderItems.id))
  const placed = Map.groupBy(rows, (row) => row.order.id)
  return [...placed.values()].map((lines) => {
    const moves = orderStatuses.filter((to) => canTransition(lines[0].order.status, to, part))
    return { ...lines[0].order, moves, cancellable: moves.includes('cancelled'), items: lines.map((line) => line.item) }
  })
}

/**
 * The orders the actor placed as a buyer, newest first, ten to a page, each with its lines as they were when it was placed, and how many orders they have in each state.
 * Given a state, only the orders in it. Given a checkout, all the orders of that checkout: another buyer's, or one of another sandbox, has none.
 */
export async function readOrders(actor: Actor | undefined, typed: unknown = {}, db: Database = getDb()) {
  const wanted = asked.safeParse(typed)
  if (!wanted.success) return none('invalid')
  if (!actor) return none('nobody')
  if (actor.role === 'admin') return none('role')
  const { checkout, status, page = 1 } = wanted.data
  const which = and(checkout ? eq(orders.checkoutId, checkout) : undefined, status ? eq(orders.status, status) : undefined)
  const inEach = await db.select({ status: orders.status, held: count() }).from(orders).innerJoin(checkouts, ofItsCheckout).where(placedBy(actor)).groupBy(orders.status)
  const counts: Partial<Record<OrderStatus, number>> = Object.fromEntries(inEach.map((each) => [each.status, each.held]))
  return { orders: await ordersOf(db, placedBy(actor), 'buyer', which, checkout ? undefined : page), counts }
}

/** One order of the actor's own, with its timeline and the rating the actor gave each line, and whether an admin has hidden that rating since. Another buyer's order, one of another sandbox and one that does not exist are all missing, and nothing tells them apart. */
export async function readOrder(actor: Actor | undefined, typed: unknown, db: Database = getDb()) {
  const wanted = one.safeParse(typed)
  if (!wanted.success) return { refused: 'invalid' as const }
  if (!actor) return { refused: 'nobody' as const }
  if (actor.role === 'admin') return { refused: 'role' as const }
  const [order] = await ordersOf(db, placedBy(actor), 'buyer', eq(orders.id, wanted.data.id))
  if (!order) return { refused: 'missing' as const }
  const given = await db
    .select({ item: reviews.orderItemId, rating: reviews.rating, body: reviews.body, hidden: sql<boolean>`${reviews.status} = 'hidden'` })
    .from(reviews)
    .where(and(eq(reviews.sandboxId, actor.sandboxId), inArray(reviews.orderItemId, order.items.map((item) => item.id))))
  const rated = new Map(given.map(({ item, ...review }) => [item, review]))
  const items = order.items.map((item) => ({ ...item, review: rated.get(item.id) }))
  return { order: { ...order, items, events: await eventsOf(db, actor.sandboxId, order.id) } }
}

function eventsOf(db: Database, sandboxId: string, id: string) {
  return db
    .select({ fromStatus: orderEvents.fromStatus, toStatus: orderEvents.toStatus, actorRole: orderEvents.actorRole, note: orderEvents.note, at: orderEvents.at })
    .from(orderEvents)
    .where(and(eq(orderEvents.sandboxId, sandboxId), eq(orderEvents.orderId, id)))
    .orderBy(asc(orderEvents.at), asc(orderEvents.id))
}

/**
 * Cancels one order of the actor's own, in one transaction: the order moves to cancelled if src/domain lets its buyer cancel it from where it stands,
 * every unit goes back into stock, up to the most a product may hold, and an order the demo wallet paid for is refunded what it cost, its share of a code already taken off. The code stays used.
 * Rows are locked in the order every order transaction takes them: the sandbox, the buyer, the order, then the products by id.
 * What a cancel undoes is the same whoever cancels, the buyer here or the seller in moveOrder, and is written once for both.
 * An order that is already cancelled answers as cancelled and nothing is written again. Another buyer's order, or one of another sandbox, is missing.
 */
export async function cancelOrder(actor: Actor | undefined, typed: unknown, db: Database = getDb()): Promise<CancelAnswer> {
  const wanted = one.safeParse(typed)
  if (!wanted.success) return { refused: 'invalid' }
  if (!actor) return { refused: 'nobody' }
  if (actor.role === 'admin') return { refused: 'role' }
  if (!(await withinLimit(db, 'cancel', actor.sandboxId))) return { refused: 'limit' }
  const { id } = wanted.data
  return unlessRefused<CancelAnswer, CancelRefusal>(db, async (tx) => {
    const buyer = await lockedBuyer(tx, actor)
    if (!buyer) throw new Refusal('nobody')
    const [order] = await tx
      .select({ status: orders.status, totalVnd: orders.totalVnd, paymentStatus: orders.paymentStatus, paymentMethod: checkouts.paymentMethod })
      .from(orders)
      .innerJoin(checkouts, ofItsCheckout)
      .where(and(eq(orders.sandboxId, actor.sandboxId), eq(orders.id, id), eq(checkouts.buyerId, actor.userId)))
      .for('no key update', { of: orders })
    if (!order) throw new Refusal('missing')
    if (order.status === 'cancelled') return { cancelled: id }
    if (!canTransition(order.status, 'cancelled', 'buyer')) throw new Refusal('state')
    await undo(tx, { ...order, sandboxId: actor.sandboxId, id, buyerId: actor.userId, walletVnd: buyer.walletVnd }, { actorId: actor.userId, actorRole: 'buyer' })
    return { cancelled: id }
  })
}

type Cancelled = { sandboxId: string; id: string; status: OrderStatus; totalVnd: number; paymentStatus: PaymentStatus; paymentMethod: PaymentMethod; buyerId: string; walletVnd: number }

async function unitsOfWithProductsLockedById(tx: Database, sandboxId: string, id: string) {
  const lines = await tx.select({ productId: orderItems.productId, quantity: orderItems.quantity }).from(orderItems).where(and(eq(orderItems.sandboxId, sandboxId), eq(orderItems.orderId, id)))
  const ordered = and(eq(products.sandboxId, sandboxId), inArray(products.id, lines.map((line) => line.productId)))
  await tx.select({ id: products.id }).from(products).where(ordered).orderBy(asc(products.id)).for('no key update')
  return sql.join(lines.map((line) => sql`(${line.productId}::uuid, ${line.quantity}::int)`), sql`, `)
}

async function undo(tx: Database, order: Cancelled, by: { actorId: string; actorRole: 'buyer' | 'seller' | 'admin' }, cancelReason?: string) {
  const { sandboxId, id } = order
  const back = await unitsOfWithProductsLockedById(tx, sandboxId, id)
  await tx.execute(sql`
    update ${products} set stock = least(${products.stock} + back.quantity, ${mostInStock}::int) from (values ${back}) as back (id, quantity)
    where ${products.sandboxId} = ${sandboxId} and ${products.id} = back.id`)
  const paid = paymentStatus(order.paymentMethod, 'cancelled')
  await tx.update(orders).set({ status: 'cancelled', paymentStatus: paid, cancelReason }).where(and(eq(orders.sandboxId, sandboxId), eq(orders.id, id)))
  await tx.insert(orderEvents).values({ sandboxId, orderId: id, fromStatus: order.status, toStatus: 'cancelled', ...by, at: sql`clock_timestamp()` })
  if (paid === 'refunded' && order.paymentStatus === 'paid' && order.totalVnd > 0) {
    await tx.update(users).set({ walletVnd: dong(order.walletVnd + order.totalVnd) }).where(and(eq(users.sandboxId, sandboxId), eq(users.id, order.buyerId)))
    await tx.insert(walletEntries).values({ sandboxId, userId: order.buyerId, amountVnd: order.totalVnd, reason: 'refund', orderId: id })
  }
}

export const longestReason = 200
export type MoveRefusal = 'invalid' | 'nobody' | 'limit' | 'missing' | 'state' | 'spent'
export type MoveAnswer = { moved?: OrderStatus; refused?: MoveRefusal; fields?: string[] }

const sold = asked.omit({ checkout: true })
const move = z.discriminatedUnion('to', [
  z.object({ id: z.uuid(), to: z.enum(['confirmed', 'shipping', 'delivered']) }),
  z.object({ id: z.uuid(), to: z.literal('cancelled'), reason: line(longestReason) }),
])

/**
 * The orders placed with the actor's own shop, newest first, ten to a page, and how many it has in each state. Given a state, only the orders in it.
 * Only a seller has any, and only those of the shop they own: another seller's orders are never among them.
 */
export async function readShopOrders(actor: Actor | undefined, typed: unknown = {}, db: Database = getDb()) {
  const wanted = sold.safeParse(typed)
  if (!wanted.success) return none('invalid')
  if (!actor) return none('nobody')
  if (actor.role !== 'seller') return none('role')
  const { status, page = 1 } = wanted.data
  const inEach = await db.select({ status: orders.status, held: count() }).from(orders).innerJoin(shops, ofItsShop).where(soldBy(actor)).groupBy(orders.status)
  const counts: Partial<Record<OrderStatus, number>> = Object.fromEntries(inEach.map((each) => [each.status, each.held]))
  return { orders: await ordersOf(db, soldBy(actor), 'seller', status ? eq(orders.status, status) : undefined, page), counts }
}

/** How many orders the actor's own shop holds in each state, and no order: what the seller's overview shows. Only a seller has any, and only of the shop they own. */
export async function countShopOrders(actor: Actor | undefined, db: Database = getDb()) {
  if (actor?.role !== 'seller') return { counts: {} as Partial<Record<OrderStatus, number>>, held: 0 }
  const inEach = await db.select({ status: orders.status, held: count() }).from(orders).innerJoin(shops, ofItsShop).where(soldBy(actor)).groupBy(orders.status)
  const counts: Partial<Record<OrderStatus, number>> = Object.fromEntries(inEach.map((each) => [each.status, each.held]))
  return { counts, held: inEach.reduce((sum, each) => sum + each.held, 0) }
}

/** One order placed with the actor's own shop, with its timeline and the moves src/domain gives its seller. An order of another shop, of another sandbox, or asked for by anyone who is not that seller is missing. */
export async function readShopOrder(actor: Actor | undefined, typed: unknown, db: Database = getDb()) {
  const wanted = one.safeParse(typed)
  if (!wanted.success) return { refused: 'invalid' as const }
  if (!actor) return { refused: 'nobody' as const }
  if (actor.role !== 'seller') return { refused: 'missing' as const }
  const [order] = await ordersOf(db, soldBy(actor), 'seller', eq(orders.id, wanted.data.id))
  if (!order) return { refused: 'missing' as const }
  return { order: { ...order, events: await eventsOf(db, actor.sandboxId, order.id) } }
}

/**
 * The one way a seller moves an order of their own shop: confirm it, ship it, deliver it, or cancel it with a reason. Whether a move may be made from where the order stands is src/domain's to say, and nothing else decides it.
 * One transaction, with rows locked in the order every order transaction takes them: the sandbox, then, for a cancel, the buyer, read from the checkout before anything is locked; the order; the products by id.
 * So of a seller's move and a buyer's cancel, or of two moves at once, one is made and the other waits, reads the order as it then stands and is refused as "state".
 * Each move is written into the order's timeline at the moment it is made, not at the moment its transaction began, so two moves that waited for each other are told in the order they were made.
 * A cancel returns stock and refunds an order the demo wallet paid for, once; a delivery marks an order paid in cash as paid and adds its units to what each product has sold.
 * An admin cancels any order of their own sandbox that is not yet delivered, with a reason, through the same lines: the same return of stock, the same refund, the code stays used; the line of the audit log is written in that transaction.
 * To anyone who is neither the seller of the order's own shop nor an admin of its sandbox the order is missing, and an admin makes no move but the cancel.
 */
export async function moveOrder(actor: Actor | undefined, typed: unknown, db: Database = getDb()): Promise<MoveAnswer> {
  const wanted = move.safeParse(typed)
  if (!wanted.success) return { refused: 'invalid', fields: fieldsOf(wanted.error) }
  if (!actor) return { refused: 'nobody' }
  const part = actor.role === 'admin' && wanted.data.to === 'cancelled' ? ('admin' as const) : ('seller' as const)
  if (actor.role !== part) return { refused: 'missing' }
  if (!(await withinLimit(db, part, actor.sandboxId))) return { refused: 'limit' }
  const { id, to } = wanted.data
  const mine = { sandboxId: actor.sandboxId }
  const whose = part === 'admin' ? and(eq(orders.sandboxId, actor.sandboxId), administering(actor)) : soldBy(actor)
  return unlessRefused<MoveAnswer, MoveRefusal>(db, async (tx) => {
    await tx.execute(sql`select 1 from ${sandboxes} where ${sandboxes.id} = ${actor.sandboxId} for key share`)
    const asItStands = () =>
      tx
        .select({ status: orders.status, totalVnd: orders.totalVnd, paymentStatus: orders.paymentStatus, paymentMethod: checkouts.paymentMethod, buyerId: checkouts.buyerId })
        .from(orders)
        .innerJoin(checkouts, ofItsCheckout)
        .innerJoin(shops, ofItsShop)
        .where(and(whose, eq(orders.id, id)))
    const [placed] = await asItStands()
    if (!placed) throw new Refusal('missing')
    const [buyer] = to === 'cancelled' ? await tx.select({ walletVnd: users.walletVnd }).from(users).where(and(eq(users.sandboxId, actor.sandboxId), eq(users.id, placed.buyerId))).for('no key update') : []
    const [order] = await asItStands().for('no key update', { of: orders })
    if (!order) throw new Refusal('missing')
    if (!canTransition(order.status, to, part)) throw new Refusal('state')
    const by = { actorId: actor.userId, actorRole: part }
    if (wanted.data.to === 'cancelled') {
      if (!buyer) throw new Refusal('missing')
      await undo(tx, { ...order, ...mine, id, walletVnd: buyer.walletVnd }, by, wanted.data.reason)
      if (part === 'admin') await record(tx, actor, { action: 'order_cancelled', targetType: 'order', targetId: id, detail: wanted.data.reason })
      return { moved: to }
    }
    if (to === 'delivered') {
      const units = await unitsOfWithProductsLockedById(tx, actor.sandboxId, id)
      await tx.execute(sql`
        update ${products} set sold_count = ${products.soldCount} + units.quantity from (values ${units}) as units (id, quantity)
        where ${products.sandboxId} = ${actor.sandboxId} and ${products.id} = units.id`)
    }
    await tx.update(orders).set({ status: to, paymentStatus: paymentStatus(order.paymentMethod, to) }).where(and(eq(orders.sandboxId, actor.sandboxId), eq(orders.id, id)))
    await tx.insert(orderEvents).values({ ...mine, orderId: id, fromStatus: order.status, toStatus: to, ...by, at: sql`clock_timestamp()` })
    return { moved: to }
  })
}

const everyOrderOf = (actor: Actor) => and(eq(orders.sandboxId, actor.sandboxId), administering(actor))

/**
 * Every order of the actor's own sandbox, whoever placed it and whichever shop it is from, newest first, ten to a page, and how many stand in each state. Given a state, only the orders in it; a page past the last is the last.
 * Each order says whether src/domain lets an admin cancel it from where it stands. Anyone who is not an admin of that sandbox is answered "missing".
 */
export async function readAllOrders(actor: Actor | undefined, typed: unknown = {}, db: Database = getDb()) {
  const wanted = sold.safeParse(typed)
  if (actor?.role !== 'admin' || !wanted.success) return { ...none('missing'), page: 1, pages: 1 }
  const { status, page = 1 } = wanted.data
  const inEach = await db.select({ status: orders.status, held: count() }).from(orders).where(everyOrderOf(actor)).groupBy(orders.status)
  const counts: Partial<Record<OrderStatus, number>> = Object.fromEntries(inEach.map((each) => [each.status, each.held]))
  const pages = Math.max(1, Math.ceil((status ? (counts[status] ?? 0) : inEach.reduce((sum, each) => sum + each.held, 0)) / ordersToAPage))
  const at = Math.min(page, pages)
  return { orders: await ordersOf(db, everyOrderOf(actor), 'admin', status ? eq(orders.status, status) : undefined, at), counts, page: at, pages }
}
