import { createHash } from 'node:crypto'
import { and, asc, eq, inArray, sql } from 'drizzle-orm'
import type { NodePgQueryResultHKT } from 'drizzle-orm/node-postgres'
import type { PgDatabase } from 'drizzle-orm/pg-core'
import { z } from 'zod'
import { dong } from '../../domain/money'
import { lineTotal, priceCheckout, unitPrice, type Code } from '../../domain/pricing'
import { paymentMethods, paymentStatus } from '../../domain/states'
import { getDb } from '../db/client'
import type * as schema from '../db/schema'
import { addresses, cartItems, checkouts, orderEvents, orderItems, orders, productImages, products, sandboxes, shops, users, voucherRedemptions, vouchers, walletEntries } from '../db/schema'
import { addressOf } from './address'
import { listed, shopping } from './cart'
import { cartLines, checkoutsPerSandbox, withinLimit } from './limits'
import { Refusal, unlessRefused, writtenHere } from './sandbox'
import type { Actor } from './users'
import { codeOf, voucherFor } from './vouchers'

type Database = PgDatabase<NodePgQueryResultHKT, typeof schema>
type Line = Awaited<ReturnType<typeof cartOf>>[number]

export type Blocked = 'empty' | 'lines' | 'gone' | 'own' | 'soldOut' | 'amount'
export type CheckoutRefusal = Blocked | 'invalid' | 'nobody' | 'role' | 'limit' | 'wallet' | 'changed' | 'placed' | 'spent' | 'voucher'
export type Placed = { id: string; paymentMethod: (typeof paymentMethods)[number]; totalVnd: number }
export type CheckoutAnswer = { checkout?: Placed; refused?: CheckoutRefusal; fields?: string[] }

const asked = z.object({ key: z.uuid(), payment: z.enum(paymentMethods), address: addressOf, code: codeOf.optional(), seen: z.string().max(64).optional() })
const shownFor = z.object({ code: z.unknown().optional() })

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
  if (lines.length > cartLines) return 'lines'
  if (lines.some((line) => !line.listed)) return 'gone'
  if (lines.some((line) => line.own)) return 'own'
  if (lines.some((line) => line.stock < line.quantity)) return 'soldOut'
  return undefined
}

const withinAnAmount = (amounts: number[]) => dong(amounts.reduce((sum, amount) => sum + amount, 0))

function billFor(lines: Line[], code?: Code) {
  const ofShop = Map.groupBy(lines, (line) => line.shopId)
  const shopIds = [...ofShop.keys()].toSorted()
  try {
    const { orders: prices, refused } = priceCheckout(shopIds.map((shopId) => ({ shopId, lines: ofShop.get(shopId) ?? [] })), code)
    const bought = shopIds.map((shopId, index) => ({
      shopId,
      ...prices[index],
      lines: (ofShop.get(shopId) ?? []).map((line) => ({ ...line, unitPriceVnd: unitPrice(line), lineTotalVnd: lineTotal(line) })),
    }))
    const sums = {
      subtotalVnd: withinAnAmount(prices.map((price) => price.subtotalVnd)),
      discountVnd: withinAnAmount(prices.map((price) => price.discountVnd)),
      shippingVnd: withinAnAmount(prices.map((price) => price.shippingVnd)),
      totalVnd: withinAnAmount(prices.map((price) => price.totalVnd)),
    }
    return { orders: bought, sums, refused }
  } catch (error) {
    if (error instanceof RangeError) return 'amount' as const
    throw error
  }
}

type Typed = Awaited<ReturnType<typeof codeFor>>
type Bill = Exclude<ReturnType<typeof billFor>, string>

async function codeFor(db: Database, actor: Actor, typed: unknown, locked: boolean) {
  if (typed === undefined || typed === '') return undefined
  const code = codeOf.safeParse(typed)
  const found = code.success ? await voucherFor(db, actor, code.data, locked) : undefined
  return { code: code.data, id: found?.id, minSpendVnd: found?.minSpendVnd, use: found && { voucher: found, at: found.at, usedByBuyer: found.usedByBuyer } }
}

function shownAs(bill: Bill, typed: Typed) {
  const shown = bill.orders.map(({ lines: bought, subtotalVnd, discountVnd, shippingVnd, totalVnd }) => ({
    shop: bought[0].shop,
    shopName: bought[0].shopName,
    subtotalVnd,
    discountVnd,
    shippingVnd,
    totalVnd,
    lines: bought.map(({ slug, title, titleEn, photo, alt, quantity, unitPriceVnd, lineTotalVnd }) => ({ slug, title, titleEn, photo, alt, quantity, unitPriceVnd, lineTotalVnd })),
  }))
  const refused = typed && (typed.use ? bill.refused : ('unknown' as const))
  const voucher = typed && { code: typed.code, refused: refused ?? undefined, minSpendVnd: refused === 'below-minimum' ? typed.minSpendVnd : undefined }
  return { shops: shown, ...bill.sums, ...(voucher && { voucher }) }
}

/**
 * The mark of a bill as a page showed it: every line, price, fee and sum of it, and the code it took off. A form hands it back, and it is only ever compared.
 * A code the page refused is no part of it: the form sends no such code, so the press orders the bill the page showed, without it.
 */
export const seenAs = ({ voucher, ...bill }: ReturnType<typeof shownAs>) =>
  createHash('sha256').update(JSON.stringify({ ...bill, code: voucher?.refused ? undefined : voucher?.code })).digest('base64url')

/**
 * What the actor's cart would cost if it were ordered now, shop by shop, as placeOrder would store it, with the code they typed taken off or refused with its reason.
 * A cart that cannot be ordered as it stands comes back with the reason and no price. A code is looked up in the actor's own sandbox only.
 */
export async function readCheckout(actor: Actor | undefined, typed: unknown = {}, db: Database = getDb()) {
  if (!actor) return { shops: [], refused: 'nobody' as const }
  if (actor.role === 'admin') return { shops: [], refused: 'role' as const }
  const lines = await cartOf(db, actor)
  if (lines.length === 0 && (await db.execute(sql`select 1 where ${shopping(actor)}`)).rows.length === 0) return { shops: [], refused: 'nobody' as const }
  const wanted = shownFor.safeParse(typed)
  const code = await codeFor(db, actor, wanted.success ? wanted.data.code : null, false)
  const bill = whyNot(lines) ?? billFor(lines, code?.use)
  if (typeof bill === 'string') return { shops: [], blocked: bill }
  return shownAs(bill, code)
}

async function answeredWith(db: Database, actor: Actor, key: string): Promise<CheckoutAnswer | undefined> {
  const refilled = sql<boolean>`exists (select 1 from ${cartItems} where ${cartItems.sandboxId} = ${actor.sandboxId} and ${cartItems.userId} = ${actor.userId})`
  const [first] = await db
    .select({ id: checkouts.id, paymentMethod: checkouts.paymentMethod, totalVnd: checkouts.totalVnd, refilled })
    .from(checkouts)
    .where(and(eq(checkouts.sandboxId, actor.sandboxId), eq(checkouts.buyerId, actor.userId), eq(checkouts.idempotencyKey, key), shopping(actor)))
  if (!first) return undefined
  return first.refilled ? { refused: 'placed' } : { checkout: { id: first.id, paymentMethod: first.paymentMethod, totalVnd: first.totalVnd } }
}

/**
 * Locks the rows every order transaction starts from, in the one order they are ever taken: the sandbox, shared, then the buyer.
 * After these come the order, the products by id, the code, and last of all, in a checkout, the sandbox's row for itself, to count.
 */
export async function lockedBuyer(tx: Database, actor: Actor) {
  await tx.execute(sql`select 1 from ${sandboxes} where ${sandboxes.id} = ${actor.sandboxId} for key share`)
  const [buyer] = await tx
    .select({ walletVnd: users.walletVnd })
    .from(users)
    .where(and(eq(users.sandboxId, actor.sandboxId), eq(users.id, actor.userId), shopping(actor)))
    .for('no key update')
  return buyer
}

/**
 * Orders everything in the actor's own cart, at most as many different products as a cart may hold, one order for each shop, in one transaction: stock, the demo wallet, the code and the orders change together or not at all.
 * The caller chooses the address, the payment method, a code and the key of this press. Every price, discount, fee and total is worked out by src/domain from rows locked in a fixed order:
 * the sandbox, the buyer, the products by id, then the code. A press that carries the mark of the bill its page showed orders only that bill: the two are compared under those locks.
 * A key that was used before answers with what it ordered the first time, unless the cart has been filled again since.
 * A sandbox places a bounded number of checkouts in its life, the ones of the history it started with not among them: they are counted once before anything is written, so a sandbox at its bound writes nothing,
 * and again last, with the sandbox's row held, so two buyers of one sandbox cannot both take the last place.
 */
export async function placeOrder(actor: Actor | undefined, typed: unknown, db: Database = getDb()): Promise<CheckoutAnswer> {
  const wanted = asked.safeParse(typed)
  if (!wanted.success) return { refused: 'invalid', fields: [...new Set(wanted.error.issues.map((issue) => issue.path.join('.')))] }
  if (!actor) return { refused: 'nobody' }
  if (actor.role === 'admin') return { refused: 'role' }
  const { key, payment, address, code, seen } = wanted.data
  const before = await answeredWith(db, actor, key)
  if (before) return before
  if (!(await withinLimit(db, 'checkout', actor.sandboxId))) return { refused: 'limit' }
  return unlessRefused<CheckoutAnswer, CheckoutRefusal>(db, async (tx) => {
    const buyer = await lockedBuyer(tx, actor)
    if (!buyer) throw new Refusal('nobody')
    const first = await answeredWith(tx, actor, key)
    if (first?.refused) throw new Refusal(first.refused)
    if (first) return first
    const placedHere = () => tx.$count(checkouts, and(eq(checkouts.sandboxId, actor.sandboxId), writtenHere(checkouts)))
    if ((await placedHere()) >= checkoutsPerSandbox) throw new Refusal('spent')
    const lines = await cartOf(tx, actor).for('no key update', { of: products })
    const voucher = await codeFor(tx, actor, code, true)
    const bill = whyNot(lines) ?? billFor(lines, voucher?.use)
    if (typeof bill === 'string') throw new Refusal(bill)
    if (voucher && (!voucher.id || bill.refused)) throw new Refusal('voucher')
    if (seen !== undefined && seenAs(shownAs(bill, voucher)) !== seen) throw new Refusal('changed')
    const dueVnd = bill.sums.totalVnd
    if (payment === 'wallet' && buyer.walletVnd < dueVnd) throw new Refusal('wallet')
    const mine = { sandboxId: actor.sandboxId }
    const [{ id: checkoutId }] = await tx
      .insert(checkouts)
      .values({ ...mine, buyerId: actor.userId, idempotencyKey: key, paymentMethod: payment, voucherId: voucher?.id, ...bill.sums })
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
    if (voucher?.id) {
      await tx.insert(voucherRedemptions).values({ ...mine, voucherId: voucher.id, userId: actor.userId, checkoutId })
      await tx.update(vouchers).set({ usedCount: sql`${vouchers.usedCount} + 1` }).where(and(eq(vouchers.sandboxId, actor.sandboxId), eq(vouchers.id, voucher.id)))
    }
    if (payment === 'wallet' && dueVnd > 0) {
      await tx.update(users).set({ walletVnd: sql`${users.walletVnd} - ${dueVnd}::int` }).where(myself)
      await tx.insert(walletEntries).values({ ...mine, userId: actor.userId, amountVnd: -dueVnd, reason: 'payment', checkoutId })
    }
    await tx.insert(addresses).values({ ...mine, userId: actor.userId, ...address }).onConflictDoUpdate({ target: [addresses.sandboxId, addresses.userId], set: address })
    const ordered = inArray(cartItems.productId, lines.map((line) => line.productId))
    await tx.delete(cartItems).where(and(eq(cartItems.sandboxId, actor.sandboxId), eq(cartItems.userId, actor.userId), ordered))
    await tx.execute(sql`select 1 from ${sandboxes} where ${sandboxes.id} = ${actor.sandboxId} for no key update`)
    if ((await placedHere()) > checkoutsPerSandbox) throw new Refusal('spent')
    return { checkout: { id: checkoutId, paymentMethod: payment, totalVnd: dueVnd } }
  })
}
