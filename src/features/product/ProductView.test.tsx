// @vitest-environment jsdom
import { cleanup, render, screen, within } from '@testing-library/react'
import { afterEach, expect, test } from 'vitest'
import type { Locale } from '../../i18n/locales'
import { seededCatalog, seededWords } from '../catalog/testing'
import { Offer, ProductView } from './ProductView'

const find = (slug: string) => seededCatalog.products.find((product) => product.slug === slug)!
const show = (slug: string, locale: Locale = 'vi', catalog = seededCatalog) =>
  render(<ProductView catalog={catalog} product={catalog.products.find((product) => product.slug === slug)!} words={seededWords.products[slug]} locale={locale} />).container
const hrefs = (scope: ParentNode) => [...scope.querySelectorAll('a')].map((link) => link.getAttribute('href'))
const plain = (element: Element | null) => element?.textContent?.replace(/\s/g, ' ')

afterEach(cleanup)

test('a product page gives the name, the way back, the deal price, the stock, the description and the shop', () => {
  const page = show('hong-tra-bao-loc-200-g')
  expect(page.querySelector('h1')?.textContent).toBe('Hồng trà Bảo Lộc 200 g')
  const trail = screen.getByRole('navigation', { name: 'Đường dẫn' })
  expect(hrefs(trail)).toEqual(['/vi', '/vi/c/dac-san'])
  expect(trail.textContent).toBe('Trang chủĐặc sảnHồng trà Bảo Lộc 200 g')
  expect(plain(page)).toContain('109.000 ₫Giá gốc 150.000 ₫')
  expect(screen.getByText('−27%')).toBeTruthy()
  expect(screen.getByText('Còn 40 sản phẩm')).toBeTruthy()
  expect(within(page.querySelector('h1')!.parentElement!).getByRole('img', { name: '5 trên 5 sao' })).toBeTruthy()
  expect(screen.getByText(seededWords.products['hong-tra-bao-loc-200-g'].description)).toBeTruthy()
  const shop = within(screen.getByRole('region', { name: 'Vườn Cao Nguyên' }))
  expect(shop.getByText('Gửi từ Lâm Đồng')).toBeTruthy()
  expect(shop.getByText(/^Nông sản và đặc sản/).hasAttribute('lang')).toBe(false)
  expect(shop.getByRole('link', { name: 'Xem gian hàng' }).getAttribute('href')).toBe('/vi/shop/vuon-cao-nguyen')
})

test('the offer the page is given replaces its own, and what it buys with stands under the stock and above the description', () => {
  const catalog = seededCatalog
  const product = find('hong-tra-bao-loc-200-g')
  render(<ProductView catalog={catalog} product={product} words={seededWords.products[product.slug]} locale="vi" offer={<Offer product={{ ...product, stock: 38 }} locale="vi" buy={<form aria-label="Mua" />} />} />)
  expect(screen.queryByText('Còn 40 sản phẩm')).toBeNull()
  const buy = screen.getByRole('form', { name: 'Mua' })
  expect(screen.getByText('Còn 38 sản phẩm').compareDocumentPosition(buy) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  expect(buy.compareDocumentPosition(screen.getByRole('heading', { name: 'Mô tả' })) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
})

test('its photograph is the large one of the gallery, with its description, and is not loaded lazily', () => {
  const page = show('non-la-co-dan-tay')
  const photo = within(screen.getByRole('group', { name: 'Ảnh sản phẩm' })).getByRole('img')
  expect(photo.getAttribute('srcset')).toBe('/catalog/non-la-400.webp 400w, /catalog/non-la-800.webp 800w')
  expect(photo.getAttribute('alt')).toBe(find('non-la-co-dan-tay').photos[0].alt)
  expect(photo.hasAttribute('loading')).toBe(false)
  expect([...page.querySelectorAll('img')].filter((image) => !image.hasAttribute('alt'))).toEqual([])
})

test('four other products of the same category follow, each linked to its page', () => {
  show('non-la-co-dan-tay')
  const others = hrefs(screen.getByRole('region', { name: 'Cùng danh mục' }))
  const sameCategory = seededCatalog.products.filter((product) => product.category === 'thu-cong' && product.slug !== 'non-la-co-dan-tay')
  expect(others).toEqual(sameCategory.slice(0, 4).map((product) => `/vi/p/${product.slug}`))
  cleanup()
  const unseen = { ...sameCategory[0], photos: [] }
  show('non-la-co-dan-tay', 'vi', { ...seededCatalog, products: seededCatalog.products.map((product) => (product === sameCategory[0] ? unseen : product)) })
  const drawn = hrefs(screen.getByRole('region', { name: 'Cùng danh mục' }))
  expect(drawn).toEqual(sameCategory.slice(1, 5).map((product) => `/vi/p/${product.slug}`))
})

test('a product without a deal, a rating or stock says so plainly', () => {
  const bare = { ...find('non-la-co-dan-tay'), dealPriceVnd: null, ratingCount: 0, ratingSum: 0, soldCount: 0, stock: 0 }
  const page = show(bare.slug, 'vi', { ...seededCatalog, products: [bare] })
  expect(screen.getByText('Tạm hết hàng')).toBeTruthy()
  expect(page.querySelector('s')).toBeNull()
  expect(screen.queryByRole('img', { name: /sao/ })).toBeNull()
  expect(screen.queryByRole('region', { name: 'Cùng danh mục' })).toBeNull()
})

test('the English page uses the English name, description and labels', () => {
  const page = show('hong-tra-bao-loc-200-g', 'en')
  expect(page.querySelector('h1')?.textContent).toBe('Bảo Lộc black tea, 200 g')
  expect(hrefs(screen.getByRole('navigation', { name: 'Breadcrumb' }))).toEqual(['/en', '/en/c/dac-san'])
  expect(screen.getByText(seededWords.products['hong-tra-bao-loc-200-g'].descriptionEn!)).toBeTruthy()
  expect(screen.getByText('40 in stock')).toBeTruthy()
  expect(screen.getByText(/^Produce and regional food packed at the farm/).getAttribute('lang')).toBeNull()
  expect(screen.getByRole('link', { name: 'Visit the shop' }).getAttribute('href')).toBe('/en/shop/vuon-cao-nguyen')
})

test('the page has one main landmark, headings in order, and the tap target on every link', () => {
  const page = show('hong-tra-bao-loc-200-g')
  expect(page.querySelectorAll('main')).toHaveLength(1)
  const levels = [...page.querySelectorAll('h1, h2, h3, h4, h5, h6')].map((heading) => Number(heading.tagName[1]))
  expect(levels).toEqual([1, 2, 2, 2])
  expect([...page.querySelectorAll('a[href]')].filter((link) => !link.classList.contains('tap'))).toEqual([])
})

test('the ratings of a product are shown as plain text under its description: the average and the count come from the ratings themselves, hostile words stay words, and a second page is linked', () => {
  const product = find('non-la-co-dan-tay')
  const hostile = '<img src=x onerror=alert(1)> <a href="https://example.com">bấm</a> ' + 'ầ'.repeat(300)
  const rated = { count: 7, sum: 30, page: 1, pages: 2, reviews: [{ author: '<b>Người mua</b>', rating: 2, body: hostile }, { author: 'Người mua thử', rating: 5, body: '' }] }
  const page = render(<ProductView catalog={seededCatalog} product={product} words={seededWords.products[product.slug]} locale="vi" rated={rated} />).container
  const said = within(screen.getByRole('region', { name: 'Đánh giá' }))
  expect(plain(said.getByText('4,3').parentElement)).toContain('4,3 trên 5')
  expect(said.getByText('7 đánh giá')).toBeTruthy()
  expect(said.getAllByRole('listitem').map((item) => item.querySelector('p')?.textContent)).toEqual(['<b>Người mua</b>', 'Người mua thử'])
  expect(said.getByText(hostile)).toBeTruthy()
  expect([page.querySelectorAll('#danh-gia img, #danh-gia b, #danh-gia a[href^="http"]').length, said.getAllByRole('listitem')[1].querySelectorAll('p').length]).toEqual([0, 1])
  expect(said.getAllByRole('img').map((stars) => stars.getAttribute('aria-label'))).toEqual(['4,3 trên 5 sao', '2 trên 5 sao', '5 trên 5 sao'])
  expect(within(page.querySelector('h1')!.parentElement!).getByRole('img', { name: '4,3 trên 5 sao' })).toBeTruthy()
  const pages = within(said.getByRole('navigation', { name: 'Các trang đánh giá' }))
  expect([pages.getByText('Trang 1 / 2').textContent, hrefs(said.getByRole('navigation', { name: 'Các trang đánh giá' }))]).toEqual(['Trang 1 / 2', ['/vi/p/non-la-co-dan-tay?reviews=2#danh-gia']])
})

test('a product nobody rated says so, shows no stars beside its name whatever its columns say, and one rating is counted as one in English', () => {
  const product = find('non-la-co-dan-tay')
  const none = { count: 0, sum: 0, page: 1, pages: 1, reviews: [] }
  const page = render(<ProductView catalog={seededCatalog} product={product} words={seededWords.products[product.slug]} locale="vi" rated={none} />).container
  expect(within(screen.getByRole('region', { name: 'Đánh giá' })).getByText(/^Chưa có đánh giá nào\./)).toBeTruthy()
  expect(within(page.querySelector('h1')!.parentElement!).queryByRole('img', { name: /trên 5 sao/ })).toBeNull()
  cleanup()
  render(<ProductView catalog={seededCatalog} product={product} words={seededWords.products[product.slug]} locale="en" rated={{ ...none, count: 1, sum: 4, reviews: [{ author: 'A', rating: 4, body: 'Good.' }] }} />)
  expect(within(screen.getByRole('region', { name: 'Ratings' })).getByText('1 rating')).toBeTruthy()
  cleanup()
  show('non-la-co-dan-tay')
  expect(screen.queryByRole('region', { name: 'Đánh giá' })).toBeNull()
})
