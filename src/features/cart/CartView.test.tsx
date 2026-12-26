// @vitest-environment jsdom
import type { ReactNode } from 'react'
import { renderToReadableStream } from 'react-dom/server'
import { beforeEach, expect, test, vi } from 'vitest'
import type { Locale } from '../../i18n/locales'
import type { CartLine } from '../../server/data/cart'
import { seededCatalog } from '../catalog/testing'
import { CartView } from './CartView'
import { BuyBox, VisitorTools } from './Visitor'

const mine = vi.hoisted(() => ({ cart: { lines: [] } as { lines: unknown[]; refused?: string }, visitor: undefined as { name?: string } | undefined }))
vi.mock('./mine', async (original) => ({ ...(await original<typeof import('./mine')>()), myCart: async () => mine.cart }))
vi.mock('../../server/auth/actor', () => ({ getVisitor: async () => mine.visitor, orResting: (work: () => unknown) => work() }))

beforeEach(() => Object.assign(mine, { cart: { lines: [] }, visitor: undefined }))

function line(slug: string, quantity: number, changes: Partial<CartLine> = {}): CartLine {
  const product = seededCatalog.products.find((each) => each.slug === slug)!
  const { title, titleEn, priceVnd, dealPriceVnd, stock, shop } = product
  const shopName = seededCatalog.shops.find((each) => each.slug === shop)!.name
  return { slug, title, titleEn, priceVnd, dealPriceVnd, stock, listed: true, quantity, ...product.photos[0], shop, shopName, ...changes }
}

async function shown(page: ReactNode) {
  const stream = await renderToReadableStream(page)
  await stream.allReady
  return new DOMParser().parseFromString((await new Response(stream).text()).replace(/<!--.*?-->/g, ''), 'text/html').body
}

const cart = (locale: Locale = 'vi') => shown(<CartView locale={locale} popular={seededCatalog.products} />)
const plain = (element: Element | null | undefined) => element?.textContent?.replace(/\s+/g, ' ').trim()
const linesOf = (page: ParentNode) => [...page.querySelectorAll('section[aria-labelledby^="gian-"] li')]
const hrefs = (scope: ParentNode) => [...scope.querySelectorAll('a')].map((link) => link.getAttribute('href'))

test('a cart with two shops lists the lines of each under its name, with photograph, price, line total and a subtotal for each shop and for the cart', async () => {
  mine.cart = { lines: [line('non-la-co-dan-tay', 2), line('hop-go-kham-xa-cu', 1), line('hong-tra-bao-loc-200-g', 3)] }
  const page = await cart()
  const shops = [...page.querySelectorAll('section[aria-labelledby^="gian-"]')]
  expect(shops.map((shop) => plain(shop.querySelector('h2')))).toEqual(['Mây Tre Lá', 'Vườn Cao Nguyên'])
  expect(shops.map((shop) => [...shop.querySelectorAll('h3')].map(plain))).toEqual([['Nón lá cọ đan tay', 'Hộp gỗ khảm xà cừ'], ['Hồng trà Bảo Lộc 200 g']])
  expect(hrefs(shops[0])).toEqual(['/vi/shop/may-tre-la', '/vi/p/non-la-co-dan-tay', '/vi/p/hop-go-kham-xa-cu'])
  expect(shops.map((shop) => plain(shop.lastElementChild))).toEqual(['Tạm tính của gian hàng 1.640.000 ₫', 'Tạm tính của gian hàng 327.000 ₫'])
  const [hat, , tea] = linesOf(page)
  expect(hat.querySelector('img')?.getAttribute('srcset')).toBe('/catalog/non-la-400.webp 400w, /catalog/non-la-800.webp 800w')
  expect(plain(hat)).toContain('95.000 ₫')
  expect(plain(hat)).toContain('Thành tiền: 190.000 ₫')
  expect(plain(tea)).toContain('109.000 ₫Giá gốc 150.000 ₫')
  expect(plain(tea)).toContain('Thành tiền: 327.000 ₫')
  expect(hat.querySelector('[role=group]')?.getAttribute('aria-label')).toBe('Số lượng Nón lá cọ đan tay')
  expect(hat.querySelector('input[name=product]')?.getAttribute('value')).toBe('non-la-co-dan-tay')
  expect(plain(page.querySelector('section[aria-labelledby=tom-tat]'))).toMatch(/^Tóm tắtTạm tính \(6 sản phẩm\)1\.967\.000 ₫Phí giao hàng và mã giảm giá/)
  expect(page.querySelector('[aria-busy]')).toBeNull()
  expect([page.querySelector('h1')?.getAttribute('tabindex'), page.querySelector('h1 + [role=status]')?.textContent]).toEqual(['-1', ''])
})

test('the cart page has one main landmark, headings in order, an alt on every photograph and the tap target on every link and button', async () => {
  mine.cart = { lines: [line('non-la-co-dan-tay', 2), line('hong-tra-bao-loc-200-g', 3)] }
  const page = await cart()
  expect(page.querySelectorAll('main')).toHaveLength(1)
  expect([...page.querySelectorAll('h1, h2, h3, h4')].map((heading) => Number(heading.tagName[1]))).toEqual([1, 2, 3, 2, 3, 2])
  expect([...page.querySelectorAll('img')].filter((image) => !image.getAttribute('alt'))).toEqual([])
  expect([...page.querySelectorAll('a[href], button')].filter((control) => !control.classList.contains('tap')).map(plain)).toEqual([])
})

test('a line that is no longer sold, or whose stock fell under what the cart holds, says so and counts only what can be bought', async () => {
  mine.cart = { lines: [line('non-la-co-dan-tay', 2, { listed: false }), line('hop-go-kham-xa-cu', 3, { stock: 1 }), line('hong-tra-bao-loc-200-g', 1, { stock: 0 })] }
  const [gone, short, out] = linesOf(await cart())
  expect([plain(gone), plain(short), plain(out)].map((text) => /Không còn bán|Chỉ còn 1|Tạm hết hàng/.exec(text ?? '')?.[0])).toEqual(['Không còn bán', 'Chỉ còn 1', 'Tạm hết hàng'])
  expect([gone, short, out].map((each) => each.querySelectorAll('[role=group]').length)).toEqual([0, 1, 0])
  expect(plain(short)).toContain('Thành tiền: 1.450.000 ₫')
  expect(plain(gone)).toContain('Thành tiền: 0 ₫')
})

test.each([
  [undefined, 'Giỏ hàng của bạn đang trống', undefined],
  ['nobody', 'Giỏ hàng của bạn đang trống', undefined],
  ['role', 'Giỏ hàng của bạn đang trống', 'Vai quản trị không mua hàng. Chọn vai Người mua ở thanh phía trên để mua thử.'],
  ['resting', undefined, 'Bản demo đang nghỉ, mời bạn quay lại sau.'],
])('an empty cart (%s) says so, leads back to the market and shows four best sellers with their photographs', async (refused, title, said) => {
  mine.cart = { lines: [], refused }
  const page = await cart()
  expect(plain(page.querySelector('.text-center p'))).toBe(title)
  expect(plain(page.querySelector('[role=alert], [role=status]:not(.sr-only)'))).toBe(said)
  const popular = page.querySelector('section[aria-labelledby=ban-chay]')!
  const bestSellers = seededCatalog.products.toSorted((a, b) => b.soldCount - a.soldCount).slice(0, 4)
  expect(hrefs(popular)).toEqual(bestSellers.map((product) => `/vi/p/${product.slug}`))
  expect(popular.querySelectorAll('img[srcset]')).toHaveLength(4)
  expect(hrefs(page).includes('/vi')).toBe(true)
})

test('the English cart uses English names and labels', async () => {
  mine.cart = { lines: [line('hong-tra-bao-loc-200-g', 1)] }
  const page = await cart('en')
  expect(plain(page.querySelector('h3'))).toBe('Bảo Lộc black tea, 200 g')
  expect(hrefs(linesOf(page)[0])).toEqual(['/en/p/hong-tra-bao-loc-200-g'])
  expect(plain(page.querySelector('section[aria-labelledby=tom-tat]'))).toMatch(/^SummarySubtotal \(1 product\)/)
})

test.each([
  [undefined, [], 'Đăng nhập', 'Giỏ hàng, chưa có sản phẩm', undefined],
  [{ name: 'Người mua thử' }, [line('non-la-co-dan-tay', 1)], 'Người mua thử', 'Giỏ hàng, 1 sản phẩm', '1'],
  [{ name: 'Người mua thử' }, [line('non-la-co-dan-tay', 2, { listed: false }), line('hop-go-kham-xa-cu', 3, { stock: 1 })], 'Người mua thử', 'Giỏ hàng, 1 sản phẩm', '1'],
  [{ name: 'Tên <b>Riêng</b>' }, [line('non-la-co-dan-tay', 2), line('hong-tra-bao-loc-200-g', 10)], 'Tên <b>Riêng</b>', 'Giỏ hàng, 12 sản phẩm', '12'],
  [{}, [], 'Đăng nhập', 'Giỏ hàng, chưa có sản phẩm', undefined],
])('the header names the visitor %j instead of asking them to sign in, and counts what can be bought of their cart, as the cart\'s own summary does', async (visitor, lines, account, summary, badge) => {
  Object.assign(mine, { visitor, cart: { lines } })
  const tools = await shown(<VisitorTools locale="vi" />)
  const [toAccount, toCart] = [...tools.querySelectorAll('a')]
  expect([toAccount.getAttribute('href'), plain(toAccount)]).toEqual(['/vi/sign-in', account])
  expect([toCart.getAttribute('href'), toCart.getAttribute('aria-label'), toCart.querySelector('.rounded-full')?.textContent]).toEqual(['/vi/cart', summary, badge])
})

test('the buy box of a product page knows how many of that product the visitor\'s cart already holds', async () => {
  mine.cart = { lines: [line('non-la-co-dan-tay', 4), line('hong-tra-bao-loc-200-g', 1)] }
  const box = await shown(<BuyBox slug="non-la-co-dan-tay" stock={40} locale="vi" />)
  expect(plain(box.querySelector('[role=status]:not(output)'))).toBe('Trong giỏ của bạn đã có 4 món này. Xem giỏ hàng')
  expect(box.querySelector('input[name=product]')?.getAttribute('value')).toBe('non-la-co-dan-tay')
  const other = await shown(<BuyBox slug="hop-go-kham-xa-cu" stock={3} locale="en" />)
  expect([plain(other.querySelector('[role=status]:not(output)')), plain(other.querySelector('button[type=submit]'))]).toEqual(['', 'Add to cart'])
})
