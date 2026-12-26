import { and, asc, desc, eq, isNotNull, isNull } from 'drizzle-orm'
import type { NodePgDatabase } from 'drizzle-orm/node-postgres'
import type { AnyPgColumn } from 'drizzle-orm/pg-core'
import type * as schema from '../db/schema'
import { categories, productImages, products, shops } from '../db/schema'
import { stillOpen } from './sandbox'

type Database = NodePgDatabase<typeof schema>

const inside = (column: AnyPgColumn, sandboxId: string) => and(eq(column, sandboxId), stillOpen(sandboxId))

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
        inside(products.sandboxId, sandboxId),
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
      .where(inside(categories.sandboxId, sandboxId))
      .orderBy(asc(categories.position)),
    shelf(db, sandboxId, true, 6),
    shelf(db, sandboxId, false, 12),
  ])
  return { categories: categoryRow, deals, fresh }
}

export type Home = Awaited<ReturnType<typeof readHome>>
export type HomeProduct = Home['fresh'][number]

export async function readCatalog(db: Database, sandboxId: string) {
  const ofTheProduct = and(eq(productImages.sandboxId, products.sandboxId), eq(productImages.productId, products.id))
  const ofTheShop = and(eq(shops.sandboxId, products.sandboxId), eq(shops.id, products.shopId))
  const ofTheCategory = and(eq(categories.sandboxId, products.sandboxId), eq(categories.id, products.categoryId))
  const listed = and(inside(products.sandboxId, sandboxId), eq(products.status, 'active'), eq(shops.status, 'active'))
  const [categoryRows, shopRows, productRows, photoRows] = await Promise.all([
    db
      .select({ slug: categories.slug, nameVi: categories.nameVi, nameEn: categories.nameEn })
      .from(categories)
      .where(inside(categories.sandboxId, sandboxId))
      .orderBy(asc(categories.position)),
    db
      .select({
        slug: shops.slug,
        name: shops.name,
        description: shops.description,
        descriptionEn: shops.descriptionEn,
        province: shops.province,
      })
      .from(shops)
      .where(and(inside(shops.sandboxId, sandboxId), eq(shops.status, 'active')))
      .orderBy(asc(shops.createdAt), asc(shops.id)),
    db
      .select({
        id: products.id,
        slug: products.slug,
        title: products.title,
        titleEn: products.titleEn,
        description: products.description,
        descriptionEn: products.descriptionEn,
        titleFolded: products.titleFolded,
        priceVnd: products.priceVnd,
        dealPriceVnd: products.dealPriceVnd,
        stock: products.stock,
        ratingSum: products.ratingSum,
        ratingCount: products.ratingCount,
        soldCount: products.soldCount,
        category: categories.slug,
        shop: shops.slug,
        province: shops.province,
      })
      .from(products)
      .innerJoin(shops, ofTheShop)
      .innerJoin(categories, ofTheCategory)
      .where(listed)
      .orderBy(desc(products.createdAt), asc(products.id)),
    db
      .select({ productId: productImages.productId, photo: productImages.path, alt: productImages.alt })
      .from(productImages)
      .innerJoin(products, ofTheProduct)
      .innerJoin(shops, ofTheShop)
      .where(listed)
      .orderBy(asc(productImages.position)),
  ])
  return {
    categories: categoryRows,
    shops: shopRows,
    products: productRows.map(({ id, ...product }) => ({
      ...product,
      photos: photoRows.filter((row) => row.productId === id).map(({ photo, alt }) => ({ photo, alt })),
    })),
  }
}

/** What one sandbox asks for a product it has on sale and how many it has left; nothing when that sandbox does not sell it. */
export async function readOffer(db: Database, sandboxId: string, slug: string) {
  const [offer] = await db
    .select({ slug: products.slug, priceVnd: products.priceVnd, dealPriceVnd: products.dealPriceVnd, stock: products.stock })
    .from(products)
    .innerJoin(shops, and(eq(shops.sandboxId, products.sandboxId), eq(shops.id, products.shopId)))
    .where(and(inside(products.sandboxId, sandboxId), eq(products.slug, slug), eq(products.status, 'active'), eq(shops.status, 'active')))
  return offer
}

export type Catalog = Awaited<ReturnType<typeof readCatalog>>
export type CatalogProduct = Catalog['products'][number]
