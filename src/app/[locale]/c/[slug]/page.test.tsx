import type { ComponentProps, ReactNode } from 'react'
import { renderToReadableStream } from 'react-dom/server'
import { expect, test, vi } from 'vitest'
import { priceBands, priceOf } from '../../../../features/catalog/listing'
import { seededCatalog } from '../../../../features/catalog/testing'
import UnknownAddress from '../../[...rest]/page'
import ProductPage, * as productRoute from '../../p/[slug]/page'
import ShopPage, * as shopRoute from '../../shop/[slug]/page'
import CategoryPage, * as categoryRoute from './page'

vi.mock('../../../../server/data', async () => {
  const { seededCatalog: catalog } = await import('../../../../features/catalog/testing')
  return { templateCatalog: async () => catalog }
})
vi.mock('next/form', () => ({ default: (props: ComponentProps<'form'>) => <form {...props} /> }))

const { products, categories, shops } = seededCatalog
const slugs = (rows: { slug: string }[]) => rows.map((row) => row.slug)
const ofTheShop = products.filter((product) => product.shop === 'may-tre-la')
const at = (locale: string, slug: string, search: Record<string, string | string[]> = {}) => ({
  params: Promise.resolve({ locale, slug }),
  searchParams: Promise.resolve(search),
})

async function listed(page: Promise<ReactNode>, locale = 'vi') {
  const stream = await renderToReadableStream(await page)
  await stream.allReady
  const streamed = (await new Response(stream).text()).split('<div hidden id="S:0">')
  const markup = streamed.at(-1) ?? ''
  return [...markup.matchAll(new RegExp(`href="/${locale}/p/([^"]+)"`, 'g'))].map(([, slug]) => slug)
}

const notFound = { digest: expect.stringContaining('404') }
const nonsense = ['khong-co', '', '__proto__', 'constructor', '../../etc/passwd', "thu-cong' or 1=1--", 'THU-CONG', 'x'.repeat(5000)]

test('every category, shop and product of the template is built ahead of the first visit', async () => {
  expect(await categoryRoute.generateStaticParams()).toEqual(categories.map(({ slug }) => ({ slug })))
  expect(await shopRoute.generateStaticParams()).toEqual(shops.map(({ slug }) => ({ slug })))
  expect(await productRoute.generateStaticParams()).toEqual(products.map(({ slug }) => ({ slug })))
})

test('a category lists its own products, and a shop its own, eight to a page', async () => {
  const handicraft = products.filter((product) => product.category === 'thu-cong')
  expect(await listed(CategoryPage(at('vi', 'thu-cong')))).toEqual(slugs(handicraft))
  expect(await listed(CategoryPage(at('en', 'thu-cong')), 'en')).toEqual(slugs(handicraft))
  expect(await listed(ShopPage(at('vi', 'may-tre-la')))).toEqual(slugs(ofTheShop.slice(0, 8)))
  expect(await listed(ShopPage(at('vi', 'may-tre-la', { page: '2' })))).toEqual(slugs(ofTheShop.slice(8)))
})

test('the address sorts and filters the listing', async () => {
  const cheapFirst = await listed(ShopPage(at('vi', 'may-tre-la', { sort: 'price-asc', price: '100-300' })))
  const { from, below } = priceBands['100-300']
  const inBand = ofTheShop.filter((product) => priceOf(product) >= from && priceOf(product) < below)
  expect(cheapFirst).toEqual(slugs(inBand.toSorted((a, b) => priceOf(a) - priceOf(b))).slice(0, 8))
  expect(cheapFirst.length).toBeGreaterThan(1)
  const rated = await listed(ShopPage(at('vi', 'may-tre-la', { rating: '4', stock: '1' })))
  expect(rated).toEqual(slugs(ofTheShop.filter((product) => product.ratingCount > 0)).slice(0, 8))
})

test.each([
  [{ page: '99' }, ofTheShop.slice(8)],
  [{ page: '0' }, ofTheShop.slice(0, 8)],
  [{ page: '-2', sort: 'cheapest', price: 'free', rating: '9', stock: 'maybe' }, ofTheShop.slice(0, 8)],
  [{ page: ['2', '3'], sort: ['price-asc', 'rating'] }, ofTheShop.slice(0, 8)],
  [{ page: '2; drop table products', q: '<script>alert(1)</script>' }, ofTheShop.slice(0, 8)],
])('the address %j falls back to a page that exists', async (search, expected) => {
  expect(await listed(ShopPage(at('vi', 'may-tre-la', search)))).toEqual(slugs(expected))
})

test.each(nonsense)('the slug %j is not found as a category, a shop or a product', async (slug) => {
  await expect(CategoryPage(at('vi', slug))).rejects.toMatchObject(notFound)
  await expect(ShopPage(at('vi', slug))).rejects.toMatchObject(notFound)
  await expect(ProductPage(at('vi', slug))).rejects.toMatchObject(notFound)
  expect(await categoryRoute.generateMetadata(at('vi', slug))).toEqual({})
  expect(await productRoute.generateMetadata(at('vi', slug))).toEqual({})
})

test('a language the site does not have, and an address no page has, are not found', async () => {
  await expect(CategoryPage(at('fr', 'thu-cong'))).rejects.toMatchObject(notFound)
  await expect(ShopPage(at('fr', 'may-tre-la'))).rejects.toMatchObject(notFound)
  await expect(ProductPage(at('fr', products[0].slug))).rejects.toMatchObject(notFound)
  const unknown = { params: Promise.resolve({ locale: 'vi', rest: ['gio-hang', 'la'] }), searchParams: Promise.resolve({}) }
  await expect(UnknownAddress(unknown)).rejects.toMatchObject(notFound)
})

test('each page is titled after what it shows, in the language of the address', async () => {
  expect(await categoryRoute.generateMetadata(at('vi', 'thu-cong'))).toEqual({ title: 'Thủ công · Chợ Mây' })
  expect(await categoryRoute.generateMetadata(at('en', 'thu-cong'))).toEqual({ title: 'Handicraft · Chợ Mây' })
  expect(await shopRoute.generateMetadata(at('vi', 'may-tre-la'))).toMatchObject({ title: 'Mây Tre Lá · Chợ Mây' })
  expect(await productRoute.generateMetadata(at('en', products[0].slug))).toEqual({
    title: `${products[0].titleEn} · Chợ Mây`,
    description: products[0].descriptionEn,
  })
  expect(await listed(ProductPage(at('vi', products[0].slug)))).toHaveLength(4)
})
