import type { ComponentProps, ReactNode } from 'react'
import { renderToReadableStream, renderToString } from 'react-dom/server'
import { beforeEach, expect, test, vi } from 'vitest'
import { priceBands, priceOf } from '../../../../features/catalog/listing'
import { seededCatalog, seededWords } from '../../../../features/catalog/testing'
import type { Catalog, Words } from '../../../../server/data'
import UnknownAddress, * as restRoute from '../../[...rest]/page'
import ProductPage, * as productRoute from '../../p/[slug]/page'
import ShopPage, * as shopRoute from '../../shop/[slug]/page'
import CategoryPage, * as categoryRoute from './page'

vi.mock('../../../../server/data', async () => {
  const { seededCatalog: catalog, seededWords: words } = await import('../../../../features/catalog/testing')
  const templateCatalog = async () => catalog
  const templateCatalogWith = async (kind: 'categories' | 'shops' | 'products', slug: string) =>
    catalog[kind].some((row) => row.slug === slug) ? catalog : undefined
  const templateReviewsWith = async (slug: string) => (catalog.products.some((row) => row.slug === slug) ? { count: 1, sum: 5, page: 1, pages: 1, reviews: [{ author: 'Của trang dựng sẵn', rating: 5, body: '' }] } : undefined)
  const templateWordsWith = async (of: 'shops' | 'products', slug: string) => (Object.hasOwn(words[of], slug) ? words[of][slug] : undefined)
  return { templateCatalog, templateCatalogWith, templateReviewsWith, templateWordsWith }
})
const mine = vi.hoisted(() => ({ catalog: undefined as Catalog | undefined, words: undefined as Record<'shops' | 'products', Record<string, Words>> | undefined, lines: [] as { slug: string; quantity: number }[] }))
vi.mock('../../../../features/catalog/mine', () => ({ myCatalog: async () => mine.catalog, myWords: async (of: 'shops' | 'products', slug: string) => (mine.words && Object.hasOwn(mine.words[of], slug) ? mine.words[of][slug] : undefined) }))
vi.mock('../../../../features/cart/mine', () => ({ myCart: async () => ({ lines: mine.lines }) }))
const ratings = vi.hoisted(() => ({ asked: [] as unknown[][] }))
vi.mock('../../../../features/product/mine', () => ({
  ratingsOf: async (...asked: unknown[]) => {
    ratings.asked.push(asked)
    return { count: 1, sum: 4, page: 1, pages: 1, reviews: [{ author: asked[2] ? 'Của phiên chợ này' : 'Của chợ mẫu', rating: 4, body: 'Tốt.' }] }
  },
}))
vi.mock('../../../../server/auth/actor', () => ({ getActor: async () => undefined, orResting: (work: () => unknown) => work() }))
vi.mock('next/form', () => ({ default: (props: ComponentProps<'form'>) => <form {...props} /> }))

const { products, categories, shops } = seededCatalog
const slugs = (rows: { slug: string }[]) => rows.map((row) => row.slug)
const ofTheShop = products.filter((product) => product.shop === 'may-tre-la')
const at = (locale: string, slug: string, search: Record<string, string | string[]> = {}) => ({
  params: Promise.resolve({ locale, slug }),
  searchParams: Promise.resolve(search),
})

beforeEach(() => {
  Object.assign(mine, { catalog: undefined, words: undefined, lines: [] })
  ratings.asked.length = 0
})

async function written(page: Promise<ReactNode>) {
  const stream = await renderToReadableStream(await page, { progressiveChunkSize: 1_000_000 })
  await stream.allReady
  return new Response(stream).text()
}

const listed = async (page: Promise<ReactNode>, locale = 'vi') =>
  [...(await written(page)).matchAll(new RegExp(`href="/${locale}/p/([^"]+)"`, 'g'))].map(([, slug]) => slug)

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
  const shop = seededWords.shops['may-tre-la']
  expect(await written(ShopPage(at('en', 'may-tre-la')))).toContain(`<p class="mt-3 max-w-[40em] text-lg wrap-anywhere">${shop.descriptionEn}</p>`)
  expect(await written(ShopPage(at('vi', 'may-tre-la')))).toContain(`<p class="mt-3 max-w-[40em] text-lg wrap-anywhere">${shop.description}</p>`)
  expect(await shopRoute.generateMetadata(at('en', 'may-tre-la'))).toMatchObject({ description: shop.descriptionEn })
  expect(await shopRoute.generateMetadata(at('vi', 'may-tre-la'))).toMatchObject({ description: shop.description })
  const product = products.find((each) => each.shop === 'may-tre-la')!
  const onItsProduct = seededWords.products[product.slug].shop
  expect(await written(ProductPage(at('en', product.slug)))).toContain(`<p class="mt-2">${shop.descriptionEn}</p>`)
  const english = shop.descriptionEn
  shop.descriptionEn = onItsProduct.descriptionEn = null
  try {
    expect(await written(ShopPage(at('en', 'may-tre-la')))).toContain(`<p lang="vi" class="mt-3 max-w-[40em] text-lg wrap-anywhere">${shop.description}</p>`)
    expect(await written(ProductPage(at('en', product.slug)))).toContain(`<p lang="vi" class="mt-2">${shop.description}</p>`)
  } finally {
    shop.descriptionEn = onItsProduct.descriptionEn = english
  }
})

test('each page is titled after what it shows, in the language of the address', async () => {
  expect(await categoryRoute.generateMetadata(at('vi', 'thu-cong'))).toMatchObject({ title: 'Thủ công · Chợ Mây', description: 'Thủ công trên Chợ Mây, từ những gian hàng nhỏ khắp ba miền.' })
  expect(await categoryRoute.generateMetadata(at('en', 'thu-cong'))).toMatchObject({ title: 'Handicraft · Chợ Mây', description: 'Handicraft on Chợ Mây, from small shops in all three regions of Vietnam.' })
  expect(await shopRoute.generateMetadata(at('vi', 'may-tre-la'))).toMatchObject({ title: 'Mây Tre Lá · Chợ Mây' })
  expect(await productRoute.generateMetadata(at('en', products[0].slug))).toMatchObject({
    title: `${products[0].titleEn} · Chợ Mây`,
    description: seededWords.products[products[0].slug].descriptionEn,
  })
  expect(await listed(ProductPage(at('vi', products[0].slug)))).toHaveLength(4)
  expect(await written(ProductPage(at('vi', products[0].slug)))).toMatch(/<input type="hidden" name="product" value="[a-z0-9-]+"\/>.*Thêm vào giỏ<\/button>/s)
})

test.each([
  ['a category', categoryRoute, 'thu-cong', '/c/thu-cong'],
  ['a shop', shopRoute, 'may-tre-la', '/shop/may-tre-la'],
  ['a product', productRoute, products[0].slug, `/p/${products[0].slug}`],
] as const)('%s of the template names its own address as the one to list, in each language, and an address the template does not have asks not to be listed', async (_, route, slug, path) => {
  for (const locale of ['vi', 'en']) {
    const said = await route.generateMetadata(at(locale, slug))
    expect(said.alternates).toEqual({ canonical: `/${locale}${path}`, languages: { vi: `/vi${path}`, en: `/en${path}`, 'x-default': `/vi${path}` } })
    expect(said.openGraph).toMatchObject({ url: `/${locale}${path}`, title: said.title })
    expect(said.robots).toBeUndefined()
  }
  const unknown = await route.generateMetadata(at('vi', `${slug}-khong-co`))
  expect(unknown).toEqual(missing)
  expect(unknown.alternates).toBeUndefined()
})

const cup = products.find((each) => each.slug === 'coc-su-soc-vang-300-ml')!
const theirs = (change: (catalog: Catalog, words: typeof seededWords) => void) => {
  const [catalog, words] = [structuredClone(seededCatalog), structuredClone(seededWords)]
  change(catalog, words)
  Object.assign(mine, { catalog, words })
}

test('a visitor who has a sandbox is shown the category, the shop and the product of that sandbox: its prices, its names and only what it has on sale', async () => {
  theirs((catalog, words) => {
    Object.assign(catalog.shops.find((shop) => shop.slug === 'may-tre-la')!, { name: 'Mây Tre Lá Mới', province: 'Huế', picture: 'non-la' })
    Object.assign(words.shops['may-tre-la'], { description: 'Đổi <b>lời</b> giới thiệu.', descriptionEn: null })
    Object.assign(catalog.products.find((product) => product.slug === cup.slug)!, { priceVnd: 123_000, dealPriceVnd: null, stock: 2 })
    catalog.products = catalog.products.filter((product) => product.slug !== 'non-la-co-dan-tay')
  })
  const shop = await written(ShopPage(at('vi', 'may-tre-la')))
  expect(shop).toContain('Mây Tre Lá Mới</h1>')
  expect(shop).toContain('Đổi &lt;b&gt;lời&lt;/b&gt; giới thiệu.</p>')
  expect(shop).toContain('Gửi từ Huế')
  expect(shop).toContain('/catalog/non-la-400.webp 400w')
  expect(shop).not.toContain('data-standing-in')
  expect(await listed(ShopPage(at('vi', 'may-tre-la', { page: '2' })))).toEqual(slugs(ofTheShop.filter((product) => product.slug !== 'non-la-co-dan-tay').slice(8)))
  expect(await listed(CategoryPage(at('vi', 'thu-cong')))).not.toContain('non-la-co-dan-tay')
  const product = await written(ProductPage(at('vi', cup.slug)))
  expect([/123\.000\s₫/.test(product), product.includes('Còn 2 sản phẩm'), /69\.000\s₫/.test(product), product.includes('Mây Tre Lá Mới</h2>')]).toEqual([true, true, false, true])
  expect(await written(ProductPage(at('vi', 'non-la-co-dan-tay')))).toContain('Không tìm thấy trang này</h1>')
  expect(await productRoute.generateMetadata(at('vi', cup.slug))).toMatchObject({ title: `${cup.title} · Chợ Mây` })
  mine.lines = [{ slug: cup.slug, quantity: 2 }]
  const held = await written(ProductPage(at('vi', cup.slug)))
  expect([held.includes('Trong giỏ của bạn đã có 2 món này.'), held.split('value="add"').length - 1]).toEqual([true, 0])
  expect((await written(ProductPage(at('vi', 'binh-gom-men-ngoc-co-nho')))).split('value="add"').length - 1).toBe(1)
})

test('a product, a shop and a category that only the visitor\'s own sandbox has are shown to them, at an address the template answers with not found', async () => {
  theirs((catalog, words) => {
    catalog.categories.push({ slug: 'do-co', nameVi: 'Đồ cổ', nameEn: 'Antiques' })
    catalog.shops.push({ slug: 'sap-moi-ab12c', name: 'Sạp Mới', province: 'Huế', picture: null })
    const ofTheStall = { description: 'Một sạp nhỏ.', descriptionEn: null }
    words.shops['sap-moi-ab12c'] = { ...ofTheStall, photos: [], shop: ofTheStall }
    words.products['gio-coi-ab12c'] = { ...words.products[cup.slug], shop: ofTheStall }
    catalog.products.unshift({ ...cup, slug: 'gio-coi-ab12c', title: 'Giỏ cói đi chợ', titleEn: null, shop: 'sap-moi-ab12c', category: 'do-co' })
  })
  expect(await listed(CategoryPage(at('vi', 'do-co')))).toEqual(['gio-coi-ab12c'])
  expect(await listed(ShopPage(at('en', 'sap-moi-ab12c')), 'en')).toEqual(['gio-coi-ab12c'])
  expect(await written(ProductPage(at('vi', 'gio-coi-ab12c')))).toContain('Giỏ cói đi chợ</h1>')
  for (const slug of nonsense) for (const page of [CategoryPage, ShopPage, ProductPage]) expect(await written(page(at('vi', slug))), slug.slice(0, 30)).toContain('Không tìm thấy trang này</h1>')
  mine.catalog = undefined
  for (const [page, slug] of [[CategoryPage, 'do-co'], [ShopPage, 'sap-moi-ab12c'], [ProductPage, 'gio-coi-ab12c']] as const) expect(await written(page(at('vi', slug))), slug).toContain('Không tìm thấy trang này</h1>')
})

test('until the visitor\'s own page arrives the template\'s stands in for it, marked as a stand-in; what arrives is not marked, for a visitor with a sandbox or without', async () => {
  for (const page of [CategoryPage(at('vi', 'thu-cong')), ShopPage(at('vi', 'may-tre-la')), ProductPage(at('vi', cup.slug)), ProductPage(at('vi', 'khong-co'))]) {
    const standIn = renderToString(await page)
    expect([standIn.includes('<div data-standing-in="" class="contents"><main id="main"'), standIn.includes('</h1>')]).toEqual([true, true])
  }
  expect(await written(ProductPage(at('vi', cup.slug)))).not.toContain('data-standing-in')
  const whole = renderToString(await ProductPage(at('vi', cup.slug)))
  expect([whole.split('value="add"').length - 1, whole.includes('aria-busy="true"')], 'the stand-in holds one buy form and nothing that is read later').toEqual([1, false])
})

test('a product page shows the ratings of the visitor\'s own sandbox when they have one and the template\'s when they have none, asked for by the product the catalogue lists and by what the address says of the page; an address that names no product asks for none', async () => {
  const hat = 'non-la-co-dan-tay'
  const anonymous = await written(ProductPage(at('vi', hat, { reviews: '3' })))
  expect([anonymous.includes('Của chợ mẫu'), anonymous.includes('Của phiên chợ này')]).toEqual([true, false])
  expect(ratings.asked).toContainEqual([hat, '3', false])
  Object.assign(mine, { catalog: seededCatalog, words: seededWords })
  const theirs = await written(ProductPage(at('vi', hat, { reviews: ['2', '9'] })))
  expect([theirs.includes('Của phiên chợ này'), theirs.includes('Của chợ mẫu'), theirs.includes('Của trang dựng sẵn')]).toEqual([true, false, false])
  expect(renderToString(await ProductPage(at('vi', hat, { reviews: '2' })))).toContain('Của trang dựng sẵn')
  expect(ratings.asked).toContainEqual([hat, ['2', '9'], true])
  ratings.asked.length = 0
  for (const slug of nonsense) await written(ProductPage(at('vi', slug, { reviews: '2' })))
  expect(ratings.asked).toEqual([])
})
