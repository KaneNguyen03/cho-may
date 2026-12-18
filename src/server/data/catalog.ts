import { and, asc, desc, eq, isNotNull, isNull } from 'drizzle-orm'
import type { NodePgDatabase } from 'drizzle-orm/node-postgres'
import type * as schema from '../db/schema'
import { categories, productImages, products, shops } from '../db/schema'

type Database = NodePgDatabase<typeof schema>

const card = {
  slug: products.slug,
  title: products.title,
  titleEn: products.titleEn,
  priceVnd: products.priceVnd,
  dealPriceVnd: products.dealPriceVnd,
  stock: products.stock,
  ratingSum: products.ratingSum,
  ratingCount: products.ratingCount,
  soldCount: products.soldCount,
  province: shops.province,
  photo: productImages.path,
  alt: productImages.alt,
}

function shelf(db: Database, sandboxId: string, onDeal: boolean, limit: number) {
  return db
    .select(card)
    .from(products)
    .innerJoin(shops, and(eq(shops.sandboxId, products.sandboxId), eq(shops.id, products.shopId)))
    .innerJoin(
      productImages,
      and(
        eq(productImages.sandboxId, products.sandboxId),
        eq(productImages.productId, products.id),
        eq(productImages.position, 0),
      ),
    )
    .where(
      and(
        eq(products.sandboxId, sandboxId),
        eq(products.status, 'active'),
        eq(shops.status, 'active'),
        onDeal ? isNotNull(products.dealPriceVnd) : isNull(products.dealPriceVnd),
      ),
    )
    .orderBy(desc(products.createdAt), asc(products.id))
    .limit(limit)
}

export async function readHome(db: Database, sandboxId: string) {
  const [categoryRow, deals, fresh] = await Promise.all([
    db
      .select({ slug: categories.slug, nameVi: categories.nameVi, nameEn: categories.nameEn })
      .from(categories)
      .where(eq(categories.sandboxId, sandboxId))
      .orderBy(asc(categories.position)),
    shelf(db, sandboxId, true, 6),
    shelf(db, sandboxId, false, 12),
  ])
  return { categories: categoryRow, deals, fresh }
}

export type Home = Awaited<ReturnType<typeof readHome>>
export type HomeProduct = Home['fresh'][number]
