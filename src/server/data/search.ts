import { and, asc, desc, eq, sql } from 'drizzle-orm'
import type { NodePgDatabase } from 'drizzle-orm/node-postgres'
import { closeEnough, foldQuery } from '../../domain/text'
import type * as schema from '../db/schema'
import { products, shops } from '../db/schema'
import { addressKey, withinLimit } from './limits'
import { stillOpen } from './sandbox'

export async function searchProducts(db: NodePgDatabase<typeof schema>, sandboxId: string, typed: string) {
  const wanted = foldQuery(typed)
  if (!wanted) return []
  const likeness = sql<number>`strict_word_similarity(${wanted}, ${products.titleFolded})`
  const found = await db
    .select({ slug: products.slug })
    .from(products)
    .innerJoin(shops, and(eq(shops.sandboxId, products.sandboxId), eq(shops.id, products.shopId)))
    .where(
      and(
        eq(products.sandboxId, sandboxId),
        stillOpen(sandboxId),
        eq(products.status, 'active'),
        eq(shops.status, 'active'),
        sql`${likeness} >= ${closeEnough}::real`,
      ),
    )
    .orderBy(desc(likeness), desc(products.soldCount), desc(products.createdAt), asc(products.id))
  return found.map((product) => product.slug)
}

export async function searchWithinLimit(db: NodePgDatabase<typeof schema>, sandboxId: string, typed: string, address: string) {
  return (await withinLimit(db, 'search', addressKey(address))) ? searchProducts(db, sandboxId, typed) : null
}
