import { expect, test } from 'vitest'
import { bandNames, defaultQuery, list, listingHref, pageSize, parseQuery, priceBands, priceOf, ratingOf, sorts } from './listing'
import { seededCatalog } from './testing'

const { products, categories } = seededCatalog
const everything = (changes: object) => {
  const first = list(products, { ...defaultQuery, ...changes })
  return Array.from({ length: first.pages }, (_, index) => list(products, { ...defaultQuery, ...changes, page: index + 1 }).products).flat()
}
const inOrder = (values: number[]) => values.every((value, index) => index === 0 || values[index - 1] <= value)

test('each sort orders the whole catalogue as its name says', () => {
  expect(everything({ sort: 'newest' })).toEqual(products)
  expect(inOrder(everything({ sort: 'price-asc' }).map(priceOf))).toBe(true)
  expect(inOrder(everything({ sort: 'price-desc' }).map((product) => -priceOf(product)))).toBe(true)
  expect(inOrder(everything({ sort: 'best-selling' }).map((product) => -product.soldCount))).toBe(true)
  expect(inOrder(everything({ sort: 'rating' }).map((product) => -ratingOf(product)))).toBe(true)
  for (const sort of sorts) expect(everything({ sort }).map((product) => product.slug).sort(), sort).toEqual(products.map((product) => product.slug).sort())
})

test('a sort goes by the deal price where there is one, and keeps the newest first among equals', () => {
  const tea = products.find((product) => product.slug === 'hong-tra-bao-loc-200-g')!
  expect(priceOf(tea)).toBe(109000)
  const unsold = everything({ sort: 'best-selling' }).filter((product) => product.soldCount === 0)
  expect(unsold).toEqual(products.filter((product) => product.soldCount === 0))
})

test.each(bandNames)('the price band %s keeps exactly the products priced inside it', (price) => {
  const { from, below } = priceBands[price]
  const kept = everything({ price })
  expect(kept.length).toBeGreaterThan(0)
  expect(kept).toEqual(products.filter((product) => priceOf(product) >= from && priceOf(product) < below))
})

test('every product falls in exactly one price band', () => {
  expect(bandNames.flatMap((price) => everything({ price })).length).toBe(products.length)
})

test('the stock filter drops what is sold out, and the rating filter what is rated under four or not at all', () => {
  const soldOut = { ...products[0], slug: 'het-hang', stock: 0 }
  expect(list([soldOut, products[1]], { ...defaultQuery, stock: '1' }).products).toEqual([products[1]])
  expect(list([soldOut, products[1]], defaultQuery).total).toBe(2)
  const poor = { ...products[0], slug: 'ba-sao', ratingSum: 7, ratingCount: 2 }
  const rated = everything({ rating: '4' })
  expect(rated).toEqual(products.filter((product) => product.ratingCount > 0 && product.ratingSum / product.ratingCount >= 4))
  expect(list([poor, ...products], { ...defaultQuery, rating: '4' }).total).toBe(rated.length)
})

test('pages hold eight products, cover each product once, and a page past the last is the last', () => {
  const first = list(products, defaultQuery)
  expect(first).toMatchObject({ total: products.length, page: 1, pages: Math.ceil(products.length / pageSize) })
  expect(first.products).toEqual(products.slice(0, pageSize))
  expect(everything({})).toEqual(products)
  expect(list(products, { ...defaultQuery, page: 999 })).toEqual(list(products, { ...defaultQuery, page: first.pages }))
  expect(list([], { ...defaultQuery, page: 3 })).toEqual({ products: [], total: 0, page: 1, pages: 1 })
})

test.each([
  [{ sort: 'cheapest', price: 'free', stock: 'yes', rating: '5', page: '0' }],
  [{ sort: ['price-asc', 'rating'], price: ['under-100'], stock: ['1'], rating: ['4'], page: ['2'] }],
  [{ sort: '', price: '', stock: '', rating: '', page: '' }],
  [{ sort: "newest'; drop table products;--", page: '1e3' }],
  [{ page: '-1' }],
  [{ page: '1000' }],
  [{ page: ' 2' }],
  [{ page: '2.5' }],
  [{ sort: '__proto__', price: 'constructor', page: 'x'.repeat(10_000) }],
  [null],
  ['sort=rating'],
])('a nonsense address %j falls back to the plain listing', (address) => {
  expect(parseQuery(address)).toEqual(defaultQuery)
})

test('a good address is read as it is written, and written back without its defaults', () => {
  const query = parseQuery({ sort: 'price-asc', price: '100-300', stock: '1', rating: '4', page: '2', utm: 'x' })
  expect(query).toEqual({ sort: 'price-asc', price: '100-300', stock: '1', rating: '4', page: 2 })
  expect(listingHref('/vi/c/dac-san', query)).toBe('/vi/c/dac-san?sort=price-asc&price=100-300&stock=1&rating=4&page=2')
  expect(listingHref('/vi/c/dac-san', defaultQuery)).toBe('/vi/c/dac-san')
  expect(parseQuery({ sort: 'rating', page: 'nine' })).toEqual({ sort: 'rating', page: 1 })
})

test('every product is on the first page of its category, two taps from the home page', () => {
  for (const category of categories) {
    const inCategory = products.filter((product) => product.category === category.slug)
    expect(list(inCategory, defaultQuery).products, category.slug).toEqual(inCategory)
  }
  expect(products.every((product) => categories.some((category) => category.slug === product.category))).toBe(true)
})
