import { sql } from 'drizzle-orm'
import { cacheLife } from 'next/cache'
import { template, templateId } from '../../../seed/template.mjs'
import { getDb } from '../db/client'
import { readCatalog, readHome, readWords } from './catalog'
import { readReviews } from './reviews'

export type { Catalog, CatalogProduct, Home, HomeProduct, Words } from './catalog'

const slugsOf = (rows: { slug: string }[]) => new Set(rows.map((row) => row.slug))
const openShops = template.shops.filter((shop) => shop.status === 'active')
const seeded = {
  categories: slugsOf(template.categories),
  shops: slugsOf(openShops),
  products: slugsOf(
    template.products.filter((product) => product.status === 'active' && openShops.some((shop) => shop.id === product.shop_id)),
  ),
}

export async function templateCatalog() {
  'use cache'
  cacheLife('max')
  return readCatalog(getDb(), templateId)
}

export async function templateCatalogWith(kind: keyof typeof seeded, slug: string) {
  return seeded[kind].has(slug) ? templateCatalog() : undefined
}

/**
 * The catalogue of one visitor's own sandbox, asked again for every request and kept in no cache.
 * A page hands it the sandbox of the session and nothing the address names: a slug is looked for in what comes back, never in a query.
 */
export async function ownCatalog(sandboxId: string) {
  return readCatalog(getDb(), sandboxId)
}

export async function templateWords(of: 'products' | 'shops', slug: string) {
  'use cache'
  cacheLife('max')
  return readWords(getDb(), templateId, of, slug)
}

/** The own words of a template product or shop, kept like the template's catalogue. Only a name the template lists is ever asked for, so no address adds an entry of its own. */
export async function templateWordsWith(of: 'products' | 'shops', slug: string) {
  return seeded[of].has(slug) ? templateWords(of, slug) : undefined
}

/** The own words of a product or a shop in one visitor's own sandbox, asked again for every request and kept in no cache. A page hands it a name it found in that sandbox's catalogue. */
export async function ownWords(sandboxId: string, of: 'products' | 'shops', slug: string) {
  return readWords(getDb(), sandboxId, of, slug)
}

/** The home page's shelves in one visitor's own sandbox, asked again for every request and kept in no cache. */
export async function ownHome(sandboxId: string) {
  return readHome(getDb(), sandboxId)
}

export async function templateHome() {
  'use cache'
  cacheLife('max')
  return readHome(getDb(), templateId)
}

export async function templateReviews(product: string, page: number) {
  'use cache'
  cacheLife('max')
  return readReviews(getDb(), templateId, product, page)
}

/** A page of a template product's ratings, kept like the template's catalogue. Only a product the template lists and a page that product has are ever asked for, so no address adds an entry of its own. */
export async function templateReviewsWith(product: string, page = 1) {
  if (!seeded.products.has(product)) return undefined
  const first = await templateReviews(product, 1)
  return page > 1 && first.pages > 1 ? templateReviews(product, Math.min(Math.floor(page), first.pages)) : first
}

/** A page of a product's ratings in one visitor's own sandbox, asked again for every request and kept in no cache. */
export async function ownReviews(sandboxId: string, product: string, page: number) {
  return readReviews(getDb(), sandboxId, product, page)
}

export async function databaseAnswers() {
  await getDb().execute(sql`select 1`)
}
