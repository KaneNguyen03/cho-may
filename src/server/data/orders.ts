import { and, asc, desc, eq } from 'drizzle-orm'
import type { NodePgQueryResultHKT } from 'drizzle-orm/node-postgres'
import type { PgDatabase } from 'drizzle-orm/pg-core'
import { z } from 'zod'
import { getDb } from '../db/client'
import type * as schema from '../db/schema'
import { checkouts, orderItems, orders, productImages, products, shops } from '../db/schema'
import { shopping } from './cart'
import type { Actor } from './users'

type Database = PgDatabase<NodePgQueryResultHKT, typeof schema>

const asked = z.object({ checkout: z.uuid().optional() })

/**
 * The orders the actor placed as a buyer, newest first, each with its lines as they were when it was placed.
 * Given a checkout, only the orders of that checkout: another buyer's, or one of another sandbox, has none.
 */
export async function readOrders(actor: Actor | undefined, typed: unknown = {}, db: Database = getDb()) {
  const wanted = asked.safeParse(typed)
  if (!wanted.success) return { orders: [], refused: 'invalid' as const }
  if (!actor) return { orders: [], refused: 'nobody' as const }
  if (actor.role === 'admin') return { orders: [], refused: 'role' as const }
  const { checkout } = wanted.data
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
    .innerJoin(checkouts, and(eq(checkouts.sandboxId, orders.sandboxId), eq(checkouts.id, orders.checkoutId)))
    .innerJoin(shops, and(eq(shops.sandboxId, orders.sandboxId), eq(shops.id, orders.shopId)))
    .innerJoin(orderItems, and(eq(orderItems.sandboxId, orders.sandboxId), eq(orderItems.orderId, orders.id)))
    .innerJoin(products, and(eq(products.sandboxId, orderItems.sandboxId), eq(products.id, orderItems.productId)))
    .leftJoin(
      productImages,
      and(eq(productImages.sandboxId, products.sandboxId), eq(productImages.productId, products.id), eq(productImages.position, 0)),
    )
    .where(
      and(
        eq(orders.sandboxId, actor.sandboxId),
        eq(checkouts.buyerId, actor.userId),
        checkout ? eq(orders.checkoutId, checkout) : undefined,
        shopping(actor),
      ),
    )
    .orderBy(desc(orders.createdAt), asc(orders.checkoutId), asc(shops.id), asc(orderItems.title), asc(orderItems.id))
  const placed = Map.groupBy(rows, (row) => row.order.id)
  return { orders: [...placed.values()].map((lines) => ({ ...lines[0].order, items: lines.map((line) => line.item) })) }
}
