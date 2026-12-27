import { and, asc, desc, eq, sql } from 'drizzle-orm'
import type { NodePgQueryResultHKT } from 'drizzle-orm/node-postgres'
import type { PgDatabase } from 'drizzle-orm/pg-core'
import { z } from 'zod'
import { tidyText } from '../../domain/text'
import { getDb } from '../db/client'
import type * as schema from '../db/schema'
import { checkouts, orderItems, orders, products, reviews, sandboxes, shops, users } from '../db/schema'
import { shopping } from './cart'
import { reviewsPerSandbox, withinLimit } from './limits'
import { Refusal, stillOpen, unlessRefused, writtenHere } from './sandbox'
import { fieldsOf } from './shops'
import type { Actor } from './users'

type Database = PgDatabase<NodePgQueryResultHKT, typeof schema>

export const longestReview = 500
export const reviewsToAPage = 5
export type ReviewRefusal = 'invalid' | 'nobody' | 'role' | 'limit' | 'missing' | 'early' | 'own' | 'reviewed' | 'full'
export type ReviewAnswer = { product?: string; refused?: ReviewRefusal; fields?: string[] }
export type ReviewPage = Awaited<ReturnType<typeof readReviews>>

const words = z.string().max(longestReview * 8).transform(tidyText).pipe(z.string().max(longestReview))
const written = z.object({ item: z.uuid(), rating: z.number().int().min(1).max(5), body: words.default('') })
const shown = z.object({ product: z.string().max(120).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/), page: z.number().int().min(1).max(1_000) })
const nothing = { count: 0, sum: 0, page: 1, pages: 1, reviews: [] as { author: string; rating: number; body: string }[] }

/**
 * One page of the ratings of one product in one sandbox, newest first, five to a page, with how many it has and what they add up to.
 * The rows are the truth about a product's rating: `rating_sum` and `rating_count` on the product repeat them for the lists, and are written in the transaction that writes a row.
 * A page past the last is the last. A hidden rating is not shown and not counted. A page hands it the sandbox of the session and a product it found in that sandbox's catalogue.
 */
export async function readReviews(db: Database, sandboxId: string, product: string, page = 1) {
  const wanted = shown.safeParse({ product, page })
  if (!wanted.success) return nothing
  const pageOf = (at: number) =>
    db
      .select({ author: users.displayName, rating: reviews.rating, body: reviews.body, held: sql<number>`(count(*) over ())::int`, sum: sql<number>`(sum(${reviews.rating}) over ())::int` })
      .from(reviews)
      .innerJoin(products, and(eq(products.sandboxId, reviews.sandboxId), eq(products.id, reviews.productId)))
      .innerJoin(users, and(eq(users.sandboxId, reviews.sandboxId), eq(users.id, reviews.authorId)))
      .where(and(eq(reviews.sandboxId, sandboxId), stillOpen(sandboxId), eq(products.slug, wanted.data.product), eq(reviews.status, 'visible')))
      .orderBy(desc(reviews.createdAt), asc(reviews.id))
      .limit(reviewsToAPage)
      .offset((at - 1) * reviewsToAPage)
  const asked = await pageOf(wanted.data.page)
  const first = asked.length === 0 && wanted.data.page > 1 ? await pageOf(1) : asked
  if (first.length === 0) return nothing
  const pages = Math.ceil(first[0].held / reviewsToAPage)
  const rows = first === asked || pages === 1 ? first : await pageOf(pages)
  return { count: first[0].held, sum: first[0].sum, page: first === asked ? wanted.data.page : pages, pages, reviews: rows.map(({ author, rating, body }) => ({ author, rating, body })) }
}

/**
 * A buyer rates one line of an order of their own, once, and only after it was delivered: a whole number of stars from 1 to 5 and up to 500 characters, tidied by src/domain and kept as plain text.
 * Nobody rates a product of their own shop. One transaction writes the rating and adds it to the product's `rating_sum` and `rating_count`, so the lists and the product's page always tell the same.
 * A sandbox writes a bounded number of ratings in its life, counted last with the sandbox's own row held, as a checkout counts.
 * Another buyer's line, one of another sandbox and one that does not exist are all missing.
 */
export async function writeReview(actor: Actor | undefined, typed: unknown, db: Database = getDb()): Promise<ReviewAnswer> {
  const wanted = written.safeParse(typed)
  if (!wanted.success) return { refused: 'invalid', fields: fieldsOf(wanted.error) }
  if (!actor) return { refused: 'nobody' }
  if (actor.role === 'admin') return { refused: 'role' }
  if (!(await withinLimit(db, 'review', actor.sandboxId))) return { refused: 'limit' }
  const { item, rating, body } = wanted.data
  const mine = { sandboxId: actor.sandboxId }
  return unlessRefused<ReviewAnswer, ReviewRefusal>(db, async (tx) => {
    await tx.execute(sql`select 1 from ${sandboxes} where ${sandboxes.id} = ${actor.sandboxId} for key share`)
    const [line] = await tx
      .select({ productId: orderItems.productId, product: products.slug, status: orders.status, own: sql<boolean>`${shops.ownerId} = ${checkouts.buyerId}`, rated: reviews.id })
      .from(orderItems)
      .innerJoin(orders, and(eq(orders.sandboxId, orderItems.sandboxId), eq(orders.id, orderItems.orderId)))
      .innerJoin(checkouts, and(eq(checkouts.sandboxId, orders.sandboxId), eq(checkouts.id, orders.checkoutId)))
      .innerJoin(shops, and(eq(shops.sandboxId, orders.sandboxId), eq(shops.id, orders.shopId)))
      .innerJoin(products, and(eq(products.sandboxId, orderItems.sandboxId), eq(products.id, orderItems.productId)))
      .leftJoin(reviews, and(eq(reviews.sandboxId, orderItems.sandboxId), eq(reviews.orderItemId, orderItems.id)))
      .where(and(eq(orderItems.sandboxId, actor.sandboxId), eq(orderItems.id, item), eq(checkouts.buyerId, actor.userId), shopping(actor)))
    if (!line) throw new Refusal('missing')
    if (line.own) throw new Refusal('own')
    if (line.status !== 'delivered') throw new Refusal('early')
    if (line.rated) throw new Refusal('reviewed')
    const kept = await tx
      .insert(reviews)
      .values({ ...mine, orderItemId: item, productId: line.productId, authorId: actor.userId, rating, body })
      .onConflictDoNothing({ target: [reviews.sandboxId, reviews.orderItemId] })
      .returning({ id: reviews.id })
    if (kept.length === 0) throw new Refusal('reviewed')
    await tx
      .update(products)
      .set({ ratingSum: sql`${products.ratingSum} + ${rating}::int`, ratingCount: sql`${products.ratingCount} + 1` })
      .where(and(eq(products.sandboxId, actor.sandboxId), eq(products.id, line.productId)))
    await tx.execute(sql`select 1 from ${sandboxes} where ${sandboxes.id} = ${actor.sandboxId} for no key update`)
    if ((await tx.$count(reviews, and(eq(reviews.sandboxId, actor.sandboxId), writtenHere(reviews)))) > reviewsPerSandbox) throw new Refusal('full')
    return { product: line.product }
  })
}
