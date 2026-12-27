import { and, asc, eq, inArray, sql } from 'drizzle-orm'
import type { NodePgQueryResultHKT } from 'drizzle-orm/node-postgres'
import type { PgDatabase } from 'drizzle-orm/pg-core'
import { z } from 'zod'
import { getDb } from '../db/client'
import type * as schema from '../db/schema'
import { cartItems, productImages, products, sandboxes, shops, users } from '../db/schema'
import { cartLines, withinLimit } from './limits'
import type { Actor } from './users'

type Database = PgDatabase<NodePgQueryResultHKT, typeof schema>

export const mostOfOne = 10
export type CartRefusal = 'invalid' | 'nobody' | 'role' | 'limit' | 'gone' | 'own' | 'soldOut' | 'most' | 'lines'
export type CartAnswer = { quantity?: number; refused?: CartRefusal }
export type CartLine = Awaited<ReturnType<typeof readCart>>['lines'][number]

const named = z.object({ product: z.string().max(120).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/) })
const counted = named.extend({ quantity: z.coerce.number().int().min(1).max(mostOfOne) })

/** Holds for an actor who may shop: an active user who is no admin, in a sandbox that is open and is not the template. */
export const shopping = (actor: Actor) => sql`exists (
  select 1 from ${users} join ${sandboxes} on ${sandboxes.id} = ${users.sandboxId}
  where ${users.sandboxId} = ${actor.sandboxId} and ${users.id} = ${actor.userId}
    and ${users.status} = 'active' and ${users.role} <> 'admin'
    and not ${sandboxes.isTemplate} and ${sandboxes.expiresAt} > now()
)`
const mine = (actor: Actor) => and(eq(cartItems.sandboxId, actor.sandboxId), eq(cartItems.userId, actor.userId), shopping(actor))
export const listed = sql<boolean | null>`${products.status} = 'active' and ${shops.status} = 'active'`

function refusedBeforeAnyRow(actor: Actor | undefined): CartRefusal | undefined {
  if (!actor) return 'nobody'
  return actor.role === 'admin' ? 'role' : undefined
}

async function whyNot(actor: Actor, product: string, how: 'add' | 'set', db: Database): Promise<CartRefusal> {
  const [found] = await db
    .select({ productId: products.id, stock: products.stock, listed, own: sql<boolean | null>`${shops.ownerId} = ${users.id}`, held: cartItems.quantity, lines: sql<number>`(select count(*)::int from ${cartItems} line where line.sandbox_id = ${users}.sandbox_id and line.user_id = ${users}.id)` })
    .from(users)
    .leftJoin(products, and(eq(products.sandboxId, users.sandboxId), eq(products.slug, product)))
    .leftJoin(shops, and(eq(shops.sandboxId, products.sandboxId), eq(shops.id, products.shopId)))
    .leftJoin(cartItems, and(eq(cartItems.sandboxId, users.sandboxId), eq(cartItems.userId, users.id), eq(cartItems.productId, products.id)))
    .where(and(eq(users.sandboxId, actor.sandboxId), eq(users.id, actor.userId), shopping(actor)))
  if (!found) return 'nobody'
  if (!found.productId || !found.listed || (how === 'set' && !found.held)) return 'gone'
  if (found.own) return 'own'
  if ((found.stock ?? 0) < 1) return 'soldOut'
  return !found.held && found.lines >= cartLines ? 'lines' : 'most'
}

async function change(actor: Actor | undefined, typed: unknown, how: 'add' | 'set', db: Database): Promise<CartAnswer> {
  const asked = counted.safeParse(typed)
  if (!asked.success) return { refused: 'invalid' }
  const refused = refusedBeforeAnyRow(actor)
  if (!actor || refused) return { refused }
  if (!(await withinLimit(db, 'cart', actor.sandboxId))) return { refused: 'limit' }
  const { product, quantity } = asked.data
  const theLine = sql`${cartItems.sandboxId} = ${products.sandboxId} and ${cartItems.userId} = ${actor.userId} and ${cartItems.productId} = ${products.id}`
  const inStock = sql`(select ${products.stock} from ${products} where ${products.sandboxId} = excluded.sandbox_id and ${products.id} = excluded.product_id)`
  const together = how === 'add' ? sql`${cartItems.quantity} + excluded.quantity` : sql`excluded.quantity`
  const write = sql`
    insert into ${cartItems} (sandbox_id, user_id, product_id, quantity)
    select ${products.sandboxId}, ${actor.userId}::uuid, ${products.id}, ${quantity}::int
    from ${products} join ${shops} on ${shops.sandboxId} = ${products.sandboxId} and ${shops.id} = ${products.shopId}
    where ${products.sandboxId} = ${actor.sandboxId} and ${products.slug} = ${product}
      and ${listed} and ${shops.ownerId} <> ${actor.userId}
      and ${quantity}::int <= least(${mostOfOne}::int, ${products.stock})
      and ${how === 'add' ? sql`true` : sql`exists (select 1 from ${cartItems} where ${theLine})`}
      and (exists (select 1 from ${cartItems} where ${theLine}) or (select count(*) from ${cartItems} line where line.sandbox_id = ${products.sandboxId} and line.user_id = ${actor.userId}) < ${cartLines}::int)
      and ${shopping(actor)}
    on conflict (sandbox_id, user_id, product_id) do update
      set quantity = ${together}
      where ${together} <= least(${mostOfOne}::int, ${inStock})
    returning quantity`
  const kept =
    how === 'set'
      ? await db.execute<{ quantity: number }>(write)
      : await db.transaction(async (tx) => {
          await tx.execute(sql`select 1 from ${sandboxes} where ${sandboxes.id} = ${actor.sandboxId} for key share`)
          await tx.execute(sql`select 1 from ${users} where ${users.sandboxId} = ${actor.sandboxId} and ${users.id} = ${actor.userId} for no key update`)
          return tx.execute<{ quantity: number }>(write)
        })
  return kept.rows[0] ? { quantity: kept.rows[0].quantity } : { refused: await whyNot(actor, product, how, db) }
}

/**
 * Puts more of one product into the actor's own cart: 1 to 10 of a product in all, never more than its stock, never the actor's own product, and never one more different product than a cart may hold.
 * An add can make a new line, so it takes the rows an order transaction starts from, the sandbox, shared, then the buyer's own row, before it counts the lines:
 * two adds of one buyer sent at the same moment are counted one after the other, and an add waits for a checkout of that buyer that is on its way.
 */
export async function addToCart(actor: Actor | undefined, typed: unknown, db: Database = getDb()) {
  return change(actor, typed, 'add', db)
}

/** Sets how many of a product the actor's own cart holds, under the rules of addToCart. */
export async function setQuantity(actor: Actor | undefined, typed: unknown, db: Database = getDb()) {
  return change(actor, typed, 'set', db)
}

export async function removeFromCart(actor: Actor | undefined, typed: unknown, db: Database = getDb()): Promise<CartAnswer> {
  const asked = named.safeParse(typed)
  if (!asked.success) return { refused: 'invalid' }
  const refused = refusedBeforeAnyRow(actor)
  if (!actor || refused) return { refused }
  if (!(await withinLimit(db, 'cart', actor.sandboxId))) return { refused: 'limit' }
  const theProduct = db
    .select({ id: products.id })
    .from(products)
    .where(and(eq(products.sandboxId, actor.sandboxId), eq(products.slug, asked.data.product)))
  const gone = await db.delete(cartItems).where(and(mine(actor), inArray(cartItems.productId, theProduct))).returning({ productId: cartItems.productId })
  return gone.length > 0 ? { quantity: 0 } : { refused: 'gone' }
}

/** The actor's own cart, shop by shop, with the price and the stock their own sandbox holds now. */
export async function readCart(actor: Actor | undefined, db: Database = getDb()) {
  const refused = refusedBeforeAnyRow(actor)
  if (!actor || refused) return { lines: [], refused }
  const lines = await db
    .select({
      slug: products.slug,
      title: products.title,
      titleEn: products.titleEn,
      priceVnd: products.priceVnd,
      dealPriceVnd: products.dealPriceVnd,
      stock: products.stock,
      listed,
      quantity: cartItems.quantity,
      photo: productImages.path,
      alt: productImages.alt,
      shop: shops.slug,
      shopName: shops.name,
    })
    .from(cartItems)
    .innerJoin(products, and(eq(products.sandboxId, cartItems.sandboxId), eq(products.id, cartItems.productId)))
    .innerJoin(shops, and(eq(shops.sandboxId, products.sandboxId), eq(shops.id, products.shopId)))
    .leftJoin(
      productImages,
      and(eq(productImages.sandboxId, products.sandboxId), eq(productImages.productId, products.id), eq(productImages.position, 0)),
    )
    .where(mine(actor))
    .orderBy(asc(shops.createdAt), asc(shops.id), asc(cartItems.createdAt), asc(products.id))
  return { lines }
}
