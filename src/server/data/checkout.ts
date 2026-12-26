import { and, asc, eq, inArray, sql } from 'drizzle-orm'
import type { NodePgQueryResultHKT } from 'drizzle-orm/node-postgres'
import type { PgDatabase } from 'drizzle-orm/pg-core'
import { z } from 'zod'
import { dong } from '../../domain/money'
import { lineTotal, priceCheckout, unitPrice } from '../../domain/pricing'
import { paymentMethods, paymentStatus } from '../../domain/states'
import { getDb } from '../db/client'
import type * as schema from '../db/schema'
import { addresses, cartItems, checkouts, orderEvents, orderItems, orders, productImages, products, sandboxes, shops, users, walletEntries } from '../db/schema'
import { addressOf } from './address'
import { listed, shopping } from './cart'
import { withinLimit } from './limits'
import { Refusal, unlessRefused } from './sandbox'
import type { Actor } from './users'

type Database = PgDatabase<NodePgQueryResultHKT, typeof schema>
type Line = Awaited<ReturnType<typeof cartOf>>[number]

export type Blocked = 'empty' | 'gone' | 'own' | 'soldOut' | 'amount'
export type CheckoutRefusal = Blocked | 'invalid' | 'nobody' | 'role' | 'limit' | 'wallet'
export type Placed = { id: string; paymentMethod: (typeof paymentMethods)[number]; totalVnd: number }
export type CheckoutAnswer = { checkout?: Placed; refused?: CheckoutRefusal; fields?: string[] }

const asked = z.object({ key: z.uuid(), payment: z.enum(paymentMethods), address: addressOf })

function cartOf(db: Database, actor: Actor) {
  return db
    .select({
      productId: products.id,
      slug: products.slug,
      title: products.title,
      titleEn: products.titleEn,
      priceVnd: products.priceVnd,
      dealPriceVnd: products.dealPriceVnd,
      stock: products.stock,
      quantity: cartItems.quantity,
      listed,
      own: sql<boolean>`${shops.ownerId} = ${cartItems.userId}`,
      shopId: shops.id,
      shop: shops.slug,
      shopName: shops.name,
      photo: productImages.path,
      alt: productImages.alt,
    })
    .from(cartItems)
    .innerJoin(products, and(eq(products.sandboxId, cartItems.sandboxId), eq(products.id, cartItems.productId)))
    .innerJoin(shops, and(eq(shops.sandboxId, products.sandboxId), eq(shops.id, products.shopId)))
    .leftJoin(
      productImages,
      and(eq(productImages.sandboxId, products.sandboxId), eq(productImages.productId, products.id), eq(productImages.position, 0)),
    )
    .where(and(eq(cartItems.sandboxId, actor.sandboxId), eq(cartItems.userId, actor.userId), shopping(actor)))
    .orderBy(asc(products.id))
}

function whyNot(lines: Line[]): Blocked | undefined {
  if (lines.length === 0) return 'empty'
  if (lines.some((line) => !line.listed)) return 'gone'
  if (lines.some((line) => line.own)) return 'own'
  if (lines.some((line) => line.stock < line.quantity)) return 'soldOut'
  return undefined
}

const added = (amounts: number[]) => dong(amounts.reduce((sum, amount) => sum + amount, 0))

/** One order for each shop, priced by src/domain and by nothing else. A sum past what an amount may be is refused, never stored. */
function billFor(lines: Line[]) {
  const ofShop = Map.groupBy(lines, (line) => line.shopId)
  const shopIds = [...ofShop.keys()].toSorted()
  try {
    const { orders: prices } = priceCheckout(shopIds.map((shopId) => ({ shopId, lines: ofShop.get(shopId) ?? [] })))
    const bought = shopIds.map((shopId, index) => ({
      shopId,
      ...prices[index],
      lines: (ofShop.get(shopId) ?? []).map((line) => ({ ...line, unitPriceVnd: unitPrice(line), lineTotalVnd: lineTotal(line) })),
    }))
    const sums = {
      subtotalVnd: added(prices.map((price) => price.subtotalVnd)),
      discountVnd: added(prices.map((price) => price.discountVnd)),
      shippingVnd: added(prices.map((price) => price.shippingVnd)),
      totalVnd: added(prices.map((price) => price.totalVnd)),
    }
    return { orders: bought, sums }
  } catch (error) {
    if (error instanceof RangeError) return 'amount' as const
    throw error
  }
}

/**
 * What the actor's cart would cost if it were ordered now, shop by shop, as placeOrder would store it.
 * A cart that cannot be ordered as it stands comes back with the reason and no price.
 */
export async function readCheckout(actor: Actor | undefined, db: Database = getDb()) {
  if (!actor) return { shops: [], refused: 'nobody' as const }
  if (actor.role === 'admin') return { shops: [], refused: 'role' as const }
  const lines = await cartOf(db, actor)
  const bill = whyNot(lines) ?? billFor(lines)
  if (typeof bill === 'string') return { shops: [], blocked: bill }
  const shown = bill.orders.map(({ lines: bought, subtotalVnd, discountVnd, shippingVnd, totalVnd }) => ({
    shop: bought[0].shop,
    shopName: bought[0].shopName,
    subtotalVnd,
    discountVnd,
    shippingVnd,
    totalVnd,
    lines: bought.map(({ slug, title, titleEn, photo, alt, quantity, unitPriceVnd, lineTotalVnd }) => ({ slug, title, titleEn, photo, alt, quantity, unitPriceVnd, lineTotalVnd })),
  }))
  return { shops: shown, ...bill.sums }
}

async function placedWith(db: Database, actor: Actor, key: string): Promise<Placed | undefined> {
  const [first] = await db
    .select({ id: checkouts.id, paymentMethod: checkouts.paymentMethod, totalVnd: checkouts.totalVnd })
    .from(checkouts)
    .where(and(eq(checkouts.sandboxId, actor.sandboxId), eq(checkouts.buyerId, actor.userId), eq(checkouts.idempotencyKey, key), shopping(actor)))
  return first
}

async function lockedBuyer(tx: Database, actor: Actor) {
  await tx.execute(sql`select 1 from ${sandboxes} where ${sandboxes.id} = ${actor.sandboxId} for key share`)
  const [buyer] = await tx
    .select({ walletVnd: users.walletVnd })
    .from(users)
    .where(and(eq(users.sandboxId, actor.sandboxId), eq(users.id, actor.userId), shopping(actor)))
    .for('no key update')
  return buyer
}

/**
 * Orders everything in the actor's own cart, one order for each shop, in one transaction: stock, the demo wallet and the orders change together or not at all.
 * The caller chooses the address, the payment method and the key of this press; every price, fee and total is worked out here from rows locked in a fixed order:
 * the sandbox, the buyer, then the products by id. A key that was used before answers with what it ordered the first time.
 */
export async function placeOrder(actor: Actor | undefined, typed: unknown, db: Database = getDb()): Promise<CheckoutAnswer> {
  const wanted = asked.safeParse(typed)
  if (!wanted.success) return { refused: 'invalid', fields: [...new Set(wanted.error.issues.map((issue) => issue.path.join('.')))] }
  if (!actor) return { refused: 'nobody' }
  if (actor.role === 'admin') return { refused: 'role' }
  const { key, payment, address } = wanted.data
  const before = await placedWith(db, actor, key)
  if (before) return { checkout: before }
  if (!(await withinLimit(db, 'checkout', actor.sandboxId))) return { refused: 'limit' }
  return unlessRefused<CheckoutAnswer, CheckoutRefusal>(db, async (tx) => {
    const buyer = await lockedBuyer(tx, actor)
    if (!buyer) throw new Refusal('nobody')
    const first = await placedWith(tx, actor, key)
    if (first) return { checkout: first }
    const lines = await cartOf(tx, actor).for('no key update', { of: products })
    const bill = whyNot(lines) ?? billFor(lines)
    if (typeof bill === 'string') throw new Refusal(bill)
    const dueVnd = bill.sums.totalVnd
    if (payment === 'wallet' && buyer.walletVnd < dueVnd) throw new Refusal('wallet')
    const mine = { sandboxId: actor.sandboxId }
    const [{ id: checkoutId }] = await tx
      .insert(checkouts)
      .values({ ...mine, buyerId: actor.userId, idempotencyKey: key, paymentMethod: payment, ...bill.sums })
      .returning({ id: checkouts.id })
    const sentTo = { recipient: address.recipient, phone: address.phone, addressLine: address.line, province: address.province }
    const paid = paymentStatus(payment, 'pending')
    const made = await tx
      .insert(orders)
      .values(
        bill.orders.map(({ shopId, subtotalVnd, discountVnd, shippingVnd, totalVnd }) => ({
          ...mine,
          ...sentTo,
          checkoutId,
          shopId,
          paymentStatus: paid,
          subtotalVnd,
          discountVnd,
          shippingVnd,
          totalVnd,
        })),
      )
      .returning({ id: orders.id, shopId: orders.shopId })
    const orderOf = new Map(made.map((order) => [order.shopId, order.id]))
    const items = bill.orders.flatMap((order) =>
      order.lines.map(({ productId, title, titleEn, quantity, unitPriceVnd, lineTotalVnd }) => ({
        ...mine,
        orderId: orderOf.get(order.shopId) ?? '',
        productId,
        title,
        titleEn,
        quantity,
        unitPriceVnd,
        lineTotalVnd,
      })),
    )
    await tx.insert(orderItems).values(items)
    await tx.insert(orderEvents).values(made.map((order) => ({ ...mine, orderId: order.id, toStatus: 'pending' as const, actorId: actor.userId, actorRole: 'buyer' as const })))
    const bought = sql.join(lines.map((line) => sql`(${line.productId}::uuid, ${line.quantity}::int)`), sql`, `)
    await tx.execute(sql`
      update ${products} set stock = ${products.stock} - bought.quantity from (values ${bought}) as bought (id, quantity)
      where ${products.sandboxId} = ${actor.sandboxId} and ${products.id} = bought.id`)
    const myself = and(eq(users.sandboxId, actor.sandboxId), eq(users.id, actor.userId))
    if (payment === 'wallet') {
      await tx.update(users).set({ walletVnd: sql`${users.walletVnd} - ${dueVnd}::int` }).where(myself)
      await tx.insert(walletEntries).values({ ...mine, userId: actor.userId, amountVnd: -dueVnd, reason: 'payment', checkoutId })
    }
    await tx.insert(addresses).values({ ...mine, userId: actor.userId, ...address }).onConflictDoUpdate({ target: [addresses.sandboxId, addresses.userId], set: address })
    const ordered = inArray(cartItems.productId, lines.map((line) => line.productId))
    await tx.delete(cartItems).where(and(eq(cartItems.sandboxId, actor.sandboxId), eq(cartItems.userId, actor.userId), ordered))
    return { checkout: { id: checkoutId, paymentMethod: payment, totalVnd: dueVnd } }
  })
}
