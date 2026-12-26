import { sql } from 'drizzle-orm'
import { cacheLife } from 'next/cache'
import { template, templateId } from '../../../seed/template.mjs'
import { getDb } from '../db/client'
import { readCatalog, readHome } from './catalog'

export type { Catalog, CatalogProduct, Home, HomeProduct } from './catalog'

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

/** The home page's shelves in one visitor's own sandbox, asked again for every request and kept in no cache. */
export async function ownHome(sandboxId: string) {
  return readHome(getDb(), sandboxId)
}

export async function templateHome() {
  'use cache'
  cacheLife('max')
  return readHome(getDb(), templateId)
}

export async function databaseAnswers() {
  await getDb().execute(sql`select 1`)
}
