import { and, asc, count, desc, eq, inArray, sql, type SQL } from 'drizzle-orm'
import type { NodePgQueryResultHKT } from 'drizzle-orm/node-postgres'
import type { PgDatabase } from 'drizzle-orm/pg-core'
import { z } from 'zod'
import { dong } from '../../domain/money'
import { canTransition, orderStatuses, paymentStatus, type OrderStatus } from '../../domain/states'
import { getDb } from '../db/client'
import type * as schema from '../db/schema'
import { checkouts, orderEvents, orderItems, orders, productImages, products, shops, users, vouchers, walletEntries } from '../db/schema'
import { shopping } from './cart'
import { lockedBuyer } from './checkout'
import { mostInStock, withinLimit } from './limits'
import { Refusal, unlessRefused } from './sandbox'
import type { Actor } from './users'

type Database = PgDatabase<NodePgQueryResultHKT, typeof schema>

export const ordersToAPage = 10
export type CancelRefusal = 'invalid' | 'nobody' | 'role' | 'limit' | 'missing' | 'state'
export type CancelAnswer = { cancelled?: string; refused?: CancelRefusal }

const asked = z.object({ checkout: z.uuid().optional(), status: z.enum(orderStatuses).optional(), page: z.number().int().min(1).max(1_000).optional() })
const one = z.object({ id: z.uuid() })
const none = <Why extends string>(refused: Why) => ({ orders: [], counts: {} as Partial<Record<OrderStatus, number>>, refused })

const ofItsCheckout = and(eq(checkouts.sandboxId, orders.sandboxId), eq(checkouts.id, orders.checkoutId))
const placedBy = (actor: Actor) => and(eq(orders.sandboxId, actor.sandboxId), eq(checkouts.buyerId, actor.userId), shopping(actor))

async function ordersOf(db: Database, actor: Actor, which: SQL | undefined, page?: number) {
  const newestFirst = db.select({ id: orders.id }).from(orders).innerJoin(checkouts, ofItsCheckout).where(and(placedBy(actor), which))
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
        placedAt: orders.createdAt,
      },
      item: {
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
    .innerJoin(shops, and(eq(shops.sandboxId, orders.sandboxId), eq(shops.id, orders.shopId)))
    .innerJoin(orderItems, and(eq(orderItems.sandboxId, orders.sandboxId), eq(orderItems.orderId, orders.id)))
    .innerJoin(products, and(eq(products.sandboxId, orderItems.sandboxId), eq(products.id, orderItems.productId)))
    .leftJoin(vouchers, and(eq(vouchers.sandboxId, checkouts.sandboxId), eq(vouchers.id, checkouts.voucherId)))
    .leftJoin(
      productImages,
      and(eq(productImages.sandboxId, products.sandboxId), eq(productImages.productId, products.id), eq(productImages.position, 0)),
    )
    .where(and(placedBy(actor), inArray(orders.id, listed)))
    .orderBy(desc(orders.createdAt), asc(orders.checkoutId), asc(shops.id), asc(orderItems.title), asc(orderItems.id))
  const placed = Map.groupBy(rows, (row) => row.order.id)
  return [...placed.values()].map((lines) => ({ ...lines[0].order, cancellable: canTransition(lines[0].order.status, 'cancelled', 'buyer'), items: lines.map((line) => line.item) }))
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
  return { orders: await ordersOf(db, actor, which, checkout ? undefined : page), counts }
}

/** One order of the actor's own, with its timeline. Another buyer's order, one of another sandbox and one that does not exist are all missing, and nothing tells them apart. */
export async function readOrder(actor: Actor | undefined, typed: unknown, db: Database = getDb()) {
  const wanted = one.safeParse(typed)
  if (!wanted.success) return { refused: 'invalid' as const }
  if (!actor) return { refused: 'nobody' as const }
  if (actor.role === 'admin') return { refused: 'role' as const }
  const [order] = await ordersOf(db, actor, eq(orders.id, wanted.data.id))
  if (!order) return { refused: 'missing' as const }
  const events = await db
    .select({ fromStatus: orderEvents.fromStatus, toStatus: orderEvents.toStatus, actorRole: orderEvents.actorRole, note: orderEvents.note, at: orderEvents.at })
    .from(orderEvents)
    .where(and(eq(orderEvents.sandboxId, actor.sandboxId), eq(orderEvents.orderId, order.id)))
    .orderBy(asc(orderEvents.at), asc(orderEvents.id))
  return { order: { ...order, events } }
}

/**
 * Cancels one order of the actor's own, in one transaction: the order moves to cancelled if src/domain lets its buyer cancel it from where it stands,
 * every unit goes back into stock, up to the most a product may hold, and an order the demo wallet paid for is refunded what it cost, its share of a code already taken off. The code stays used.
 * Rows are locked in the order every order transaction takes them: the sandbox, the buyer, the order, then the products by id.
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
    const mine = { sandboxId: actor.sandboxId }
    const lines = await tx.select({ productId: orderItems.productId, quantity: orderItems.quantity }).from(orderItems).where(and(eq(orderItems.sandboxId, actor.sandboxId), eq(orderItems.orderId, id)))
    const ordered = and(eq(products.sandboxId, actor.sandboxId), inArray(products.id, lines.map((line) => line.productId)))
    await tx.select({ id: products.id }).from(products).where(ordered).orderBy(asc(products.id)).for('no key update')
    const back = sql.join(lines.map((line) => sql`(${line.productId}::uuid, ${line.quantity}::int)`), sql`, `)
    await tx.execute(sql`
      update ${products} set stock = least(${products.stock} + back.quantity, ${mostInStock}::int) from (values ${back}) as back (id, quantity)
      where ${products.sandboxId} = ${actor.sandboxId} and ${products.id} = back.id`)
    const paid = paymentStatus(order.paymentMethod, 'cancelled')
    await tx.update(orders).set({ status: 'cancelled', paymentStatus: paid }).where(and(eq(orders.sandboxId, actor.sandboxId), eq(orders.id, id)))
    await tx.insert(orderEvents).values({ ...mine, orderId: id, fromStatus: order.status, toStatus: 'cancelled', actorId: actor.userId, actorRole: 'buyer' })
    if (paid === 'refunded' && order.paymentStatus === 'paid' && order.totalVnd > 0) {
      await tx.update(users).set({ walletVnd: dong(buyer.walletVnd + order.totalVnd) }).where(and(eq(users.sandboxId, actor.sandboxId), eq(users.id, actor.userId)))
      await tx.insert(walletEntries).values({ ...mine, userId: actor.userId, amountVnd: order.totalVnd, reason: 'refund', orderId: id })
    }
    return { cancelled: id }
  })
}
