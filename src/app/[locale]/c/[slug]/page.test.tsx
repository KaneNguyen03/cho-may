import type { ComponentProps, ReactNode } from 'react'
import { renderToReadableStream } from 'react-dom/server'
import { expect, test, vi } from 'vitest'
import { priceBands, priceOf } from '../../../../features/catalog/listing'
import { seededCatalog } from '../../../../features/catalog/testing'
import UnknownAddress, * as restRoute from '../../[...rest]/page'
import ProductPage, * as productRoute from '../../p/[slug]/page'
import ShopPage, * as shopRoute from '../../shop/[slug]/page'
import CategoryPage, * as categoryRoute from './page'

vi.mock('../../../../server/data', async () => {
  const { seededCatalog: catalog } = await import('../../../../features/catalog/testing')
  const templateCatalog = async () => catalog
  const templateCatalogWith = async (kind: 'categories' | 'shops' | 'products', slug: string) =>
    catalog[kind].some((row) => row.slug === slug) ? catalog : undefined
  return { templateCatalog, templateCatalogWith }
})
vi.mock('../../../../server/auth/actor', () => ({ getActor: async () => undefined, orResting: (work: () => unknown) => work() }))
vi.mock('next/form', () => ({ default: (props: ComponentProps<'form'>) => <form {...props} /> }))

const { products, categories, shops } = seededCatalog
const slugs = (rows: { slug: string }[]) => rows.map((row) => row.slug)
const ofTheShop = products.filter((product) => product.shop === 'may-tre-la')
const at = (locale: string, slug: string, search: Record<string, string | string[]> = {}) => ({
  params: Promise.resolve({ locale, slug }),
  searchParams: Promise.resolve(search),
})

async function written(page: Promise<ReactNode>) {
  const stream = await renderToReadableStream(await page)
  await stream.allReady
  return new Response(stream).text()
}

const listed = async (page: Promise<ReactNode>, locale = 'vi') =>
  [...((await written(page)).split('<div hidden id="S:0">').at(-1) ?? '').matchAll(new RegExp(`href="/${locale}/p/([^"]+)"`, 'g'))].map(([, slug]) => slug)

const notFound = { digest: expect.stringContaining('404') }
const missing = { title: 'Không tìm thấy trang này · Chợ Mây', robots: { index: false } }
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

test.each(nonsense)('the slug %j gets the not-found page, written by the server, as a category, a shop or a product', async (slug) => {
  for (const page of [CategoryPage, ShopPage, ProductPage]) {
    const markup = await written(page(at('vi', slug)))
    expect(markup).toContain('Không tìm thấy trang này</h1>')
    expect(markup).toContain('href="/vi"')
    expect(markup).not.toContain('/vi/p/')
  }
  expect(await categoryRoute.generateMetadata(at('vi', slug))).toEqual(missing)
  expect(await shopRoute.generateMetadata(at('vi', slug))).toEqual(missing)
  expect(await productRoute.generateMetadata(at('vi', slug))).toEqual(missing)
})

test('an address no page has gets the not-found page in its language, and a language the site does not have is not found', async () => {
  const unknown = (locale: string) => ({ params: Promise.resolve({ locale, rest: ['gio-hang', 'la'] }), searchParams: Promise.resolve({}) })
  expect(await written(UnknownAddress(unknown('en')))).toContain('This page is not here</h1>')
  expect(await restRoute.generateMetadata(unknown('vi'))).toEqual(missing)
  expect(restRoute.generateStaticParams()).toHaveLength(1)
  await expect(UnknownAddress(unknown('fr'))).rejects.toMatchObject(notFound)
  await expect(CategoryPage(at('fr', 'thu-cong'))).rejects.toMatchObject(notFound)
  await expect(ShopPage(at('fr', 'may-tre-la'))).rejects.toMatchObject(notFound)
  await expect(ProductPage(at('fr', products[0].slug))).rejects.toMatchObject(notFound)
  expect(await productRoute.generateMetadata(at('fr', products[0].slug))).toEqual({})
  expect(await restRoute.generateMetadata(unknown('fr'))).toEqual({})
})

test('a shop describes itself in the language of the address, and words it has only in Vietnamese are marked as Vietnamese', async () => {
  const shop = shops.find((each) => each.slug === 'may-tre-la')!
  expect(await written(ShopPage(at('en', 'may-tre-la')))).toContain(`<p class="mt-3 max-w-[40em] text-lg">${shop.descriptionEn}</p>`)
  expect(await written(ShopPage(at('vi', 'may-tre-la')))).toContain(`<p class="mt-3 max-w-[40em] text-lg">${shop.description}</p>`)
  expect(await shopRoute.generateMetadata(at('en', 'may-tre-la'))).toMatchObject({ description: shop.descriptionEn })
  expect(await shopRoute.generateMetadata(at('vi', 'may-tre-la'))).toMatchObject({ description: shop.description })
  const product = products.find((each) => each.shop === 'may-tre-la')!
  expect(await written(ProductPage(at('en', product.slug)))).toContain(`<p class="mt-2">${shop.descriptionEn}</p>`)
  const english = shop.descriptionEn
  shop.descriptionEn = null
  try {
    expect(await written(ShopPage(at('en', 'may-tre-la')))).toContain(`<p lang="vi" class="mt-3 max-w-[40em] text-lg">${shop.description}</p>`)
    expect(await written(ProductPage(at('en', product.slug)))).toContain(`<p lang="vi" class="mt-2">${shop.description}</p>`)
  } finally {
    shop.descriptionEn = english
  }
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
  expect(await written(ProductPage(at('vi', products[0].slug)))).toMatch(/<input type="hidden" name="product" value="[a-z0-9-]+"\/>.*Thêm vào giỏ<\/button>/s)
})
