// @vitest-environment jsdom
import type { ReactNode } from 'react'
import { renderToReadableStream } from 'react-dom/server'
import { beforeEach, expect, test, vi } from 'vitest'
import { CheckoutView } from './CheckoutView'
import { DoneView } from './DoneView'

const mine = vi.hoisted(() => ({ checkout: {} as object, orders: undefined as object | undefined, asked: [] as unknown[] }))
vi.mock('next/navigation', () => ({ useRouter: () => ({ replace: () => undefined }), useSearchParams: () => new URLSearchParams(), unstable_rethrow: () => undefined }))
vi.mock('./mine', () => ({
  myCheckout: async (code: unknown) => {
    mine.asked.push(code)
    return mine.checkout
  },
  myOrders: async (id: unknown) => {
    mine.asked.push(id)
    return mine.orders
  },
}))
vi.mock('./actions', () => ({ order: async () => ({}) }))
vi.mock('../../server/data/address', () => ({ provinces: ['Hà Nội', 'Huế'] }))

beforeEach(() => Object.assign(mine, { checkout: {}, orders: undefined, asked: [] }))

async function shown(page: ReactNode) {
  const stream = await renderToReadableStream(page, { progressiveChunkSize: 1_000_000 })
  await stream.allReady
  return new DOMParser().parseFromString((await new Response(stream).text()).replace(/<!--.*?-->/g, ''), 'text/html').body
}

const plain = (element: Element | null | undefined) => element?.textContent?.replace(/\s+/g, ' ').trim()
const item = (slug: string, title: string, photo: string, quantity: number, unitPriceVnd: number) => ({ slug, title, titleEn: `${title} (en)`, photo, alt: `Ảnh ${title}`, quantity, unitPriceVnd, lineTotalVnd: quantity * unitPriceVnd })
const shops = [
  { shop: 'may-tre-la', shopName: 'Mây Tre Lá', subtotalVnd: 190_000, discountVnd: 0, shippingVnd: 0, totalVnd: 190_000, lines: [item('non-la-co-dan-tay', 'Nón lá cọ đan tay', 'non-la', 2, 95_000)] },
  { shop: 'vuon-cao-nguyen', shopName: 'Vườn Cao Nguyên', subtotalVnd: 89_000, discountVnd: 0, shippingVnd: 15_000, totalVnd: 104_000, lines: [item('phin', 'Phin cà phê', 'phin-ca-phe', 1, 89_000)] },
]
const bill = { shops, subtotalVnd: 279_000, discountVnd: 0, shippingVnd: 15_000, totalVnd: 294_000 }
const vouchers = [{ code: 'GIAM20K', kind: 'fixed', value: 20_000, maxDiscountVnd: null, minSpendVnd: 150_000 }, { code: 'MAY10', kind: 'percent', value: 10, maxDiscountVnd: 30_000, minSpendVnd: 100_000 }, { code: 'TET7', kind: 'percent', value: 7, maxDiscountVnd: null, minSpendVnd: 0 }]
const ready = { bill, vouchers, address: { recipient: 'Người mua thử', phone: '0123 456 780', line: '12 ngõ Chợ Mây', province: 'Hà Nội' }, balanceVnd: 2_000_000, seen: 'the-mark', press: 'the-key' }

test('the checkout shows the order shop by shop as the server priced it, with photographs, fees and one total, and its form carries the key and the mark', async () => {
  mine.checkout = { bill, ready }
  const page = await shown(<CheckoutView locale="vi" />)
  expect([...page.querySelectorAll('h1, h2, h3')].map((heading) => `${heading.tagName} ${plain(heading)}`)).toEqual(['H1 Đặt hàng', 'H2 Địa chỉ nhận hàng', 'H2 Thanh toán', 'H2 Mã giảm giá', 'H3 Mã đang dùng được', 'H2 Đơn hàng của bạn', 'H3 Mây Tre Lá', 'H3 Vườn Cao Nguyên', 'H2 Tổng thanh toán'])
  expect([...page.querySelectorAll('section[aria-labelledby=ma-giam-gia] li')].map(plain)).toEqual(['GIAM20K Giảm 20.000 ₫, cho đơn từ 150.000 ₫Dùng mã GIAM20K', 'MAY10 Giảm 10 %, tối đa 30.000 ₫, cho đơn từ 100.000 ₫Dùng mã MAY10', 'TET7 Giảm 7 %Dùng mã TET7'])
  const [first, second] = [...page.querySelectorAll('section[aria-labelledby^="don-"]:not([aria-labelledby=don-hang])')]
  expect(plain(first)).toBe('Gian hàngMây Tre LáNón lá cọ đan tay95.000 ₫ · Số lượng: 2190.000 ₫Tiền hàng 190.000 ₫Phí giao hàngMiễn phíTổng đơn này190.000 ₫')
  expect(plain(second)).toContain('Phí giao hàng15.000 ₫Tổng đơn này104.000 ₫')
  expect([...page.querySelectorAll('li img')].map((photo) => [photo.getAttribute('srcset'), photo.getAttribute('alt')])).toEqual([['/catalog/non-la-400.webp 400w, /catalog/non-la-800.webp 800w', 'Ảnh Nón lá cọ đan tay'], ['/catalog/phin-ca-phe-400.webp 400w, /catalog/phin-ca-phe-800.webp 800w', 'Ảnh Phin cà phê']])
  expect(plain(page.querySelector('section[aria-labelledby=tong]'))).toBe('Tổng thanh toánTiền hàng (3 sản phẩm)279.000 ₫Phí giao hàng15.000 ₫Tổng cộng294.000 ₫2 đơn hàng. Mỗi gian hàng gói và giao một đơn riêng.Đặt hàngQuay lại giỏ hàng')
  expect(['key', 'seen', 'locale', 'code'].map((name) => page.querySelector(`input[type=hidden][name=${name}]`)?.getAttribute('value'))).toEqual(['the-key', 'the-mark', 'vi', ''])
  expect(plain(page.querySelector('#tra-bang-vi'))).toBe('Ví đang có 2.000.000 ₫. Đây là tiền demo, không phải tiền thật.')
  expect([page.querySelectorAll('main').length, page.querySelector('[aria-current=step]')?.textContent, page.querySelector('[aria-busy]')]).toEqual([1, '2Đặt hàng', null])
  expect(plain((await shown(<CheckoutView locale="en" />)).querySelector('section[aria-labelledby^="don-may"]'))).toContain('Nón lá cọ đan tay (en)₫95,000 · Quantity: 2')
})

test('a code in the address is handed on as it was typed; once applied, each shop shows its share, the summary names the code, and the other codes stay on offer', async () => {
  const shared = [{ ...shops[0], discountVnd: 19_000, totalVnd: 171_000 }, { ...shops[1], discountVnd: 8_900, totalVnd: 95_100 }]
  const discounted = { ...bill, shops: shared, discountVnd: 27_900, totalVnd: 266_100, voucher: { code: 'MAY10' } }
  mine.checkout = { bill: discounted, ready: { ...ready, bill: discounted } }
  const page = await shown(<CheckoutView locale="vi" address={Promise.resolve({ code: ' may10 ', total: '1' })} />)
  expect(mine.asked).toEqual([' may10 '])
  expect([...page.querySelectorAll('section[aria-labelledby^="don-"]:not([aria-labelledby=don-hang])')].map((shop) => plain(shop)?.split('Phí giao hàng')[1])).toEqual(['Miễn phíGiảm giá (MAY10)−19.000 ₫Tổng đơn này171.000 ₫', '15.000 ₫Giảm giá (MAY10)−8.900 ₫Tổng đơn này95.100 ₫'])
  expect(plain(page.querySelector('section[aria-labelledby=tong]'))).toContain('Phí giao hàng15.000 ₫Giảm giá (MAY10)−27.900 ₫Tổng cộng266.100 ₫')
  expect(plain(page.querySelector('section[aria-labelledby=ma-giam-gia] [role=status]'))).toBe('MAY10 Đã giảm 27.900 ₫ cho lần đặt này.')
  expect([page.querySelector('input[type=hidden][name=code]')?.getAttribute('value'), [...page.querySelectorAll('section[aria-labelledby=ma-giam-gia] li span.font-semibold')].map(plain)]).toEqual(['MAY10', ['GIAM20K', 'TET7']])
})

test.each([
  [{ code: 'HETHAN', refused: 'ended' }, 'Mã này đã hết hạn.', 'HETHAN'],
  [{ code: 'GIAM20K', refused: 'below-minimum', minSpendVnd: 150_000 }, 'Mã này cần tiền hàng từ 150.000 ₫ trở lên.', 'GIAM20K'],
  [{ refused: 'unknown' }, 'Không có mã giảm giá này.', ''],
] as const)('a code that is refused, %j, says why beside its field, takes nothing off and is not carried by the form', async (voucher, said, kept) => {
  mine.checkout = { bill: { ...bill, voucher }, ready: { ...ready, bill: { ...bill, voucher } } }
  const page = await shown(<CheckoutView locale="vi" address={Promise.resolve({ code: ['a', 'b'] })} />)
  const box = page.querySelector('section[aria-labelledby=ma-giam-gia] input')
  expect([plain(page.querySelector('section[aria-labelledby=ma-giam-gia] [role=alert]')), box?.getAttribute('value'), box?.getAttribute('aria-invalid')]).toEqual([said, kept, 'true'])
  expect([page.querySelector('input[type=hidden][name=code]')?.getAttribute('value'), plain(page.querySelector('section[aria-labelledby=tong]'))?.includes('Giảm giá')]).toEqual(['', false])
})

test('a visitor whose cart is empty and who has placed orders is led to them, not told about a first press', async () => {
  mine.checkout = { bill: { shops: [], blocked: 'empty' }, placed: 2 }
  const part = (await shown(<CheckoutView locale="vi" />)).querySelector('main > div:last-child')!
  expect([plain(part.querySelector('.text-center')), [...part.querySelectorAll('a')].map((link) => link.getAttribute('href'))]).toEqual(['Giỏ hàng của bạn đang trốngPhiên chợ của bạn đã có 2 đơn hàng. Nếu bạn vừa bấm đặt hàng, đơn nằm ở đó.Xem đơn hàng của bạn', ['/vi/orders']])
})

test.each([
  [{ bill: { shops: [], blocked: 'empty' } }, undefined, 'Giỏ hàng của bạn đang trống', ['/vi']],
  [{ bill: { shops: [], refused: 'nobody' } }, undefined, 'Giỏ hàng của bạn đang trống', ['/vi']],
  [{ bill: { shops: [], refused: 'role' } }, 'Vai quản trị không mua hàng. Chọn vai Người mua ở thanh phía trên để mua thử.', undefined, ['/vi']],
  [{ bill: { shops: [], blocked: 'soldOut' } }, 'Trong giỏ có món nhiều hơn số còn trong kho. Hãy quay lại giỏ hàng và giảm số lượng.', undefined, ['/vi/cart']],
  [{ bill: { shops: [], blocked: 'gone' } }, 'Trong giỏ có món không còn bán. Hãy quay lại giỏ hàng và xóa món đó.', undefined, ['/vi/cart']],
  [{ bill: { shops: [], blocked: 'amount' } }, 'Tổng tiền của giỏ này vượt mức trang demo tính được. Hãy quay lại giỏ hàng và bớt món.', undefined, ['/vi/cart']],
  [{ refused: 'resting' }, 'Bản demo đang nghỉ, mời bạn quay lại sau.', undefined, []],
])('a cart that cannot be ordered, %j, has no form: the page says why and where to go', async (checkout, said, empty, ways) => {
  mine.checkout = checkout
  const part = (await shown(<CheckoutView locale="vi" />)).querySelector('main > div:last-child')!
  expect([part.querySelector('form'), plain(part.querySelector('[role=alert], [role=status]')), plain(part.querySelector('.text-center p'))]).toEqual([null, said, empty])
  expect([...part.querySelectorAll('a')].map((link) => link.getAttribute('href'))).toEqual(ways)
})

const address = (id?: unknown) => Promise.resolve({ id })
const placed = (changes: object = {}) => ({ id: 'o1', ...shops[0], items: shops[0].lines, status: 'pending', paymentStatus: 'unpaid', recipient: 'Trần <b>Mây</b>', phone: '0912 345 678', addressLine: '1 ngõ Chợ Mây', province: 'Huế', ...changes })

test('the confirmation names each order with its state, where it goes and how it is paid, and writes what the visitor typed as plain text', async () => {
  mine.orders = { orders: [placed(), placed({ id: 'o2', ...shops[1], items: shops[1].lines })] }
  const page = await shown(<DoneView locale="vi" address={address('the-id')} />)
  expect(mine.asked).toEqual(['the-id'])
  expect([...page.querySelectorAll('h1, h2, h3')].map(plain)).toEqual(['Đặt hàng thành công', 'Đơn hàng của bạn', 'Mây Tre Lá', 'Vườn Cao Nguyên', 'Giao đến'])
  expect(plain(page.querySelector('h1 ~ p.text-lg'))).toBe('Chợ Mây đã ghi 2 đơn hàng, mỗi gian hàng một đơn. Người bán sẽ xác nhận rồi gói hàng.')
  expect(plain(page.querySelector('section[aria-labelledby=giao-den]'))).toBe('Giao đếnTrần <b>Mây</b>0912 345 6781 ngõ Chợ Mây, HuếBạn trả 294.000 ₫ bằng tiền mặt khi nhận hàng.Xem đơn hàng của bạnTiếp tục dạo chợ')
  expect([page.querySelector('b'), page.querySelectorAll('li img[srcset]').length, page.querySelector('[aria-current=step]')?.textContent]).toEqual([null, 2, '3Hoàn tất'])
  expect([...page.querySelectorAll('section[aria-labelledby=don-o1] span, section[aria-labelledby=don-may-tre-la] p > span')].map(plain)).toEqual(['Chờ xác nhận', 'Chưa thanh toán'])
  mine.orders = { orders: [placed({ paymentStatus: 'paid', status: 'shipping' })], balanceVnd: 1_810_000 }
  const paid = await shown(<DoneView locale="vi" address={address('the-id')} />)
  expect(plain(paid.querySelector('section[aria-labelledby=giao-den]'))).toContain('Đã trừ 190.000 ₫ từ ví demo. Ví còn 1.810.000 ₫.')
  expect([...paid.querySelectorAll('section[aria-labelledby=don-may-tre-la] p > span')].map(plain)).toEqual(['Đã thanh toán'])
})

test.each([
  [undefined, 'An order can be seen only in the demo it was placed in, and goes when that demo ends.'],
  [{ orders: [] }, 'An order can be seen only in the demo it was placed in, and goes when that demo ends.'],
  [{ refused: 'resting' }, 'The demo is resting. Please come back later.'],
])('an id that leads to no order of the visitor\'s, %j, gets the page that says so, with one main landmark and the way home', async (orders, said) => {
  mine.orders = orders
  const page = await shown(<DoneView locale="en" address={address(['a', 'b'])} />)
  expect([page.querySelectorAll('main').length, plain(page.querySelector('h1')), plain(page.querySelector('h1 + *')), page.querySelector('a')?.getAttribute('href')]).toEqual([1, 'This order is not here', said, '/en'])
})
