import { sql } from 'drizzle-orm'
import { cacheLife } from 'next/cache'
import { template, templateId } from '../../../seed/template.mjs'
import { getDb } from '../db/client'
import { readCatalog, readHome, readOffer } from './catalog'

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
 * The price and the stock of a product in a visitor's own sandbox, asked again for every request and kept in no cache.
 * Only a slug the template lists reaches the database: a sandbox is a copy of the template, so any other slug has no answer there.
 */
export async function ownOffer(sandboxId: string, slug: string) {
  return seeded.products.has(slug) ? readOffer(getDb(), sandboxId, slug) : undefined
}

export async function templateHome() {
  'use cache'
  cacheLife('max')
  return readHome(getDb(), templateId)
}

export async function databaseAnswers() {
  await getDb().execute(sql`select 1`)
}
