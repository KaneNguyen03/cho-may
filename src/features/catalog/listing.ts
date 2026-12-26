import { z } from 'zod'
import type { CatalogProduct } from '../../server/data'

export const pageSize = 8
export const sorts = ['newest', 'best-selling', 'rating', 'price-asc', 'price-desc'] as const
export const priceBands = {
  'under-100': { from: 0, below: 100_000 },
  '100-300': { from: 100_000, below: 300_000 },
  '300-1000': { from: 300_000, below: 1_000_000 },
  'over-1000': { from: 1_000_000, below: Infinity },
}
export const bandNames = Object.keys(priceBands) as [PriceBand, ...PriceBand[]]
export const minRating = 4

export type PriceBand = keyof typeof priceBands

const query = z.object({
  sort: z.enum(sorts).catch('newest'),
  price: z.enum(bandNames).optional().catch(undefined),
  stock: z.literal('1').optional().catch(undefined),
  rating: z.literal(String(minRating)).optional().catch(undefined),
  page: z
    .string()
    .regex(/^[1-9]\d{0,2}$/)
    .transform(Number)
    .catch(1),
})

export type ListingQuery = z.infer<typeof query>

export const defaultQuery: ListingQuery = { sort: 'newest', page: 1 }

export function parseQuery(address: unknown): ListingQuery {
  const parsed = query.safeParse(address)
  return parsed.success ? parsed.data : defaultQuery
}

export function listingHref(path: string, { sort, price, stock, rating, page }: ListingQuery, kept: Record<string, string> = {}) {
  const search = new URLSearchParams(kept)
  if (sort !== 'newest') search.set('sort', sort)
  if (price) search.set('price', price)
  if (stock) search.set('stock', stock)
  if (rating) search.set('rating', rating)
  if (page > 1) search.set('page', String(page))
  return search.size > 0 ? `${path}?${search}` : path
}

export const priceOf = (product: CatalogProduct) => product.dealPriceVnd ?? product.priceVnd
export const ratingOf = (product: CatalogProduct) => (product.ratingCount > 0 ? product.ratingSum / product.ratingCount : 0)

const orders: Record<ListingQuery['sort'], (a: CatalogProduct, b: CatalogProduct) => number> = {
  newest: () => 0,
  'best-selling': (a, b) => b.soldCount - a.soldCount,
  rating: (a, b) => ratingOf(b) - ratingOf(a) || b.ratingCount - a.ratingCount,
  'price-asc': (a, b) => priceOf(a) - priceOf(b),
  'price-desc': (a, b) => priceOf(b) - priceOf(a),
}

export function list(products: CatalogProduct[], { sort, price, stock, rating, page }: ListingQuery) {
  const { from, below } = price ? priceBands[price] : { from: 0, below: Infinity }
  const kept = products
    .filter((product) => priceOf(product) >= from && priceOf(product) < below)
    .filter((product) => !stock || product.stock > 0)
    .filter((product) => !rating || Math.round(ratingOf(product) * 10) / 10 >= minRating)
    .toSorted(orders[sort])
  const pages = Math.max(1, Math.ceil(kept.length / pageSize))
  const shown = Math.min(page, pages)
  return { products: kept.slice((shown - 1) * pageSize, shown * pageSize), total: kept.length, page: shown, pages }
}
