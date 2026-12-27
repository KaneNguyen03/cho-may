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

/**
 * What every listing of one sandbox shows, and no more: its categories, its open shops, and each product on sale as a card shows it, with its first photograph.
 * A product's description and its other photographs, and a shop's own words, are on one page each and are read for that page alone, by readWords.
 */
export async function readCatalog(db: Database, sandboxId: string) {
  const ofTheShop = and(eq(shops.sandboxId, products.sandboxId), eq(shops.id, products.shopId))
  const ofTheCategory = and(eq(categories.sandboxId, products.sandboxId), eq(categories.id, products.categoryId))
  const itsFirstPhoto = and(eq(productImages.sandboxId, products.sandboxId), eq(productImages.productId, products.id), eq(productImages.position, 0))
  const [categoryRows, shopRows, productRows] = await Promise.all([
    db
      .select({ slug: categories.slug, nameVi: categories.nameVi, nameEn: categories.nameEn })
      .from(categories)
      .where(inside(categories.sandboxId, sandboxId))
      .orderBy(asc(categories.position)),
    db
      .select({ slug: shops.slug, name: shops.name, province: shops.province, picture: shops.picture })
      .from(shops)
      .where(and(inside(shops.sandboxId, sandboxId), eq(shops.status, 'active')))
      .orderBy(asc(shops.createdAt), asc(shops.id)),
    db
      .select({
        slug: products.slug,
        title: products.title,
        titleEn: products.titleEn,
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
        photo: productImages.path,
        alt: productImages.alt,
      })
      .from(products)
      .innerJoin(shops, ofTheShop)
      .innerJoin(categories, ofTheCategory)
      .leftJoin(productImages, itsFirstPhoto)
      .where(and(inside(products.sandboxId, sandboxId), eq(products.status, 'active'), eq(shops.status, 'active')))
      .orderBy(desc(products.createdAt), asc(products.id)),
  ])
  return {
    categories: categoryRows,
    shops: shopRows,
    products: productRows.map(({ photo, alt, ...product }) => ({ ...product, photos: photo === null ? [] : [{ photo, alt: alt ?? '' }] })),
  }
}

/**
 * What only the page of one product or of one shop shows: its description in both languages and, for a product, every photograph of it and the words of its shop. Nothing for one that is not on sale or not open,
 * or that only another sandbox holds. A page hands it a name it has already found in the catalogue of the same sandbox.
 */
export async function readWords(db: Database, sandboxId: string, of: 'products' | 'shops', slug: string) {
  if (of === 'shops') {
    const [shop] = await db
      .select({ description: shops.description, descriptionEn: shops.descriptionEn })
      .from(shops)
      .where(and(inside(shops.sandboxId, sandboxId), eq(shops.slug, slug), eq(shops.status, 'active')))
    return shop && { ...shop, photos: [] as { photo: string; alt: string }[], shop }
  }
  const rows = await db
    .select({ description: products.description, descriptionEn: products.descriptionEn, photo: productImages.path, alt: productImages.alt, ofItsShop: shops.description, ofItsShopEn: shops.descriptionEn })
    .from(products)
    .innerJoin(shops, and(eq(shops.sandboxId, products.sandboxId), eq(shops.id, products.shopId)))
    .leftJoin(productImages, and(eq(productImages.sandboxId, products.sandboxId), eq(productImages.productId, products.id)))
    .where(and(inside(products.sandboxId, sandboxId), eq(products.slug, slug), eq(products.status, 'active'), eq(shops.status, 'active')))
    .orderBy(asc(productImages.position))
  if (rows.length === 0) return undefined
  const [{ description, descriptionEn, ofItsShop, ofItsShopEn }] = rows
  return { description, descriptionEn, shop: { description: ofItsShop, descriptionEn: ofItsShopEn }, photos: rows.flatMap(({ photo, alt }) => (photo === null ? [] : [{ photo, alt: alt ?? '' }])) }
}

export type Catalog = Awaited<ReturnType<typeof readCatalog>>
export type CatalogProduct = Catalog['products'][number]
export type Words = NonNullable<Awaited<ReturnType<typeof readWords>>>
