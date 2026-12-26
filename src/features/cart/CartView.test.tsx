// @vitest-environment jsdom
import type { ReactNode } from 'react'
import { renderToReadableStream, renderToString } from 'react-dom/server'
import { beforeEach, expect, test, vi } from 'vitest'
import type { Locale } from '../../i18n/locales'
import type { CartLine } from '../../server/data/cart'
import { seededCatalog } from '../catalog/testing'
import { CartView } from './CartView'
import { VisitorsOffer, VisitorTools } from './Visitor'

type Own = { own?: { slug: string; priceVnd: number; dealPriceVnd: number | null; stock: number } }
const mine = vi.hoisted(() => ({ cart: { lines: [] } as { lines: unknown[]; refused?: string }, visitor: undefined as { name?: string } | undefined, offer: undefined as Own | undefined, placed: 0, onSale: undefined as { products: typeof seededCatalog.products } | undefined }))
vi.mock('./mine', async (original) => ({ ...(await original<typeof import('./mine')>()), myCart: async () => mine.cart, myOffer: async () => mine.offer }))
vi.mock('../../server/auth/actor', () => ({ getVisitor: async () => mine.visitor, orResting: (work: () => unknown) => work() }))
vi.mock('../catalog/mine', () => ({ myCatalog: async () => mine.onSale }))
vi.mock('../orders/mine', () => ({ myOrderCount: async () => mine.placed }))

beforeEach(() => Object.assign(mine, { cart: { lines: [] }, visitor: undefined, offer: undefined, placed: 0, onSale: undefined }))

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
  const summary = page.querySelector('section[aria-labelledby=tom-tat]')!
  expect(plain(summary)).toBe('Tóm tắtTạm tính (6 sản phẩm)1.967.000 ₫Phí giao hàng được tính ở bước đặt hàng.Đặt hàngTiếp tục dạo chợ')
  expect(hrefs(summary)).toEqual(['/vi/checkout', '/vi'])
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

test('a cart with a line that cannot be bought whole has no way to the checkout and says what to do first', async () => {
  mine.cart = { lines: [line('non-la-co-dan-tay', 2), line('hop-go-kham-xa-cu', 3, { stock: 1 })] }
  const summary = (await cart()).querySelector('section[aria-labelledby=tom-tat]')!
  expect(hrefs(summary)).toEqual(['/vi'])
  expect(plain(summary)).toContain('Hãy xóa hoặc giảm các món được đánh dấu, rồi mới đặt hàng được.')
})

test('the sums of a cart are the money rules\' own: a cart worth more than an amount may be is given no sum, and the page still stands', async () => {
  mine.cart = { lines: [line('non-la-co-dan-tay', 2, { priceVnd: 2_000_000_000 }), line('hong-tra-bao-loc-200-g', 3)] }
  const page = await cart()
  expect(plain(linesOf(page)[0])).toContain('Thành tiền: —')
  expect(plain(linesOf(page)[1])).toContain('Thành tiền: 327.000 ₫')
  expect(plain(page.querySelector('section[aria-labelledby=tom-tat]'))).toContain('Tạm tính (5 sản phẩm)—')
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

test('an empty cart of a visitor who has placed orders leads to them: an order whose answer was lost is one tap away', async () => {
  mine.placed = 3
  const page = await cart()
  expect(plain(page.querySelector('.text-center'))).toBe('Giỏ hàng của bạn đang trốngPhiên chợ của bạn đã có 3 đơn hàng. Nếu bạn vừa bấm đặt hàng, đơn nằm ở đó.Xem đơn hàng của bạn')
  expect(page.querySelector('.text-center a')?.getAttribute('href')).toBe('/vi/orders')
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

const hat = seededCatalog.products.find((each) => each.slug === 'non-la-co-dan-tay')!
const offer = (locale: Locale = 'vi') => shown(<VisitorsOffer product={hat} locale={locale} />)
const stockOf = (box: ParentNode) => plain(box.querySelector('p.text-pine'))

test('the offer of a product page knows how many of that product the visitor\'s cart already holds', async () => {
  mine.cart = { lines: [line('non-la-co-dan-tay', 4), line('hong-tra-bao-loc-200-g', 1)] }
  const box = await offer()
  expect(plain(box.querySelector('[role=status]:not(output)'))).toBe('Trong giỏ của bạn đã có 4 món này. Xem giỏ hàng')
  expect(box.querySelector('input[name=product]')?.getAttribute('value')).toBe('non-la-co-dan-tay')
  mine.cart = { lines: [] }
  const other = await offer('en')
  expect([plain(other.querySelector('[role=status]:not(output)')), plain(other.querySelector('button[type=submit]'))]).toEqual(['', 'Add to cart'])
})

test('a visitor without a sandbox is offered the template\'s price and stock; one with a sandbox is offered their own, which an order has lowered', async () => {
  expect([stockOf(await offer()), plain((await offer()).querySelector('span.block'))]).toEqual(['Còn 40 sản phẩm', '95.000 ₫'])
  mine.offer = { own: { slug: hat.slug, priceVnd: 95_000, dealPriceVnd: 80_000, stock: 3 } }
  const theirs = await offer()
  expect([stockOf(theirs), plain(theirs.querySelector('span.block'))]).toEqual(['Còn 3 sản phẩm', '80.000 ₫Giá gốc 95.000 ₫'])
  mine.cart = { lines: [line('non-la-co-dan-tay', 3, { stock: 3 })] }
  expect((await offer()).querySelector('button[type=submit]')).toBeNull()
  mine.offer = { own: { slug: hat.slug, priceVnd: 95_000, dealPriceVnd: null, stock: 0 } }
  const soldOut = await offer()
  expect([stockOf(soldOut), soldOut.querySelector('button[type=submit]')]).toEqual(['Tạm hết hàng', null])
})

test('until the visitor\'s own offer arrives the template\'s stands in for it and is marked busy; the visitor\'s own is not', async () => {
  const standIn = renderToString(<VisitorsOffer product={hat} locale="vi" />)
  expect([standIn.includes('<div aria-busy="true">'), standIn.includes('Còn 40 sản phẩm')]).toEqual([true, true])
  expect((await offer()).querySelector('[aria-busy]')).toBeNull()
})

test('a product the visitor\'s own sandbox no longer sells is offered with no price, stock or button, only the word that it is gone', async () => {
  mine.offer = {}
  const gone = await offer()
  expect(plain(gone.querySelector('[role=status]'))).toBe('Món này hiện không còn bán.')
  expect([gone.querySelector('form'), gone.querySelector('span.block'), stockOf(gone)]).toEqual([null, null, undefined])
})
