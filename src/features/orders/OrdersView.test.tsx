// @vitest-environment jsdom
import type { ReactNode } from 'react'
import { renderToReadableStream } from 'react-dom/server'
import { beforeEach, expect, test, vi } from 'vitest'
import { OrdersView, timeOf } from './OrdersView'
import { OrderView } from './OrderView'

const mine = vi.hoisted(() => ({ list: undefined as object | undefined, order: undefined as object | undefined, asked: [] as unknown[] }))
vi.mock('./mine', () => ({
  myOrderList: async (asked: unknown) => {
    mine.asked.push(asked)
    return mine.list
  },
  myOrder: async (id: unknown) => {
    mine.asked.push(id)
    return mine.order
  },
}))
vi.mock('./actions', () => ({ cancel: async () => ({}) }))
vi.mock('next/navigation', () => ({ unstable_rethrow: () => undefined }))

beforeEach(() => Object.assign(mine, { list: undefined, order: undefined, asked: [] }))

async function shown(page: ReactNode) {
  const stream = await renderToReadableStream(page, { progressiveChunkSize: 1_000_000 })
  await stream.allReady
  return new DOMParser().parseFromString((await new Response(stream).text()).replace(/<!--.*?-->/g, ''), 'text/html').body
}

const plain = (element: Element | null | undefined) => element?.textContent?.replace(/\s+/g, ' ').trim()
const placedAt = new Date('2026-12-26T10:40:00Z')
const item = (slug: string, title: string, photo: string, quantity: number, unitPriceVnd: number) => ({ slug, title, titleEn: `${title} (en)`, photo, alt: `Ảnh ${title}`, quantity, unitPriceVnd, lineTotalVnd: quantity * unitPriceVnd })
const sentTo = { recipient: 'Trần <b>Mây</b>', phone: '0912 345 678', addressLine: '1 ngõ Chợ Mây', province: 'Huế' }
const first = { id: 'o1', checkoutId: 'c1', shop: 'may-tre-la', shopName: 'Mây Tre Lá', status: 'pending', paymentMethod: 'wallet', paymentStatus: 'paid', code: 'MAY10', subtotalVnd: 259_000, discountVnd: 24_589, shippingVnd: 0, totalVnd: 234_411, ...sentTo, placedAt, cancellable: true, items: [item('non-la-co-dan-tay', 'Nón lá cọ đan tay', 'non-la', 2, 95_000), item('coc-su', 'Cốc sứ sọc vàng', 'coc-su', 1, 69_000)] }
const second = { ...first, id: 'o2', shop: 'vuon-cao-nguyen', shopName: 'Vườn Cao Nguyên', status: 'cancelled', paymentStatus: 'refunded', subtotalVnd: 57_000, discountVnd: 5_411, shippingVnd: 15_000, totalVnd: 66_589, cancellable: false, items: [item('ot', 'Ớt chỉ thiên tươi', 'ot', 3, 19_000)] }
const list = (changes: object = {}) => ({ orders: [first, second], counts: { pending: 11, cancelled: 1 }, held: 12, status: undefined, page: 1, pages: 2, ...changes })
const address = (asked: Record<string, unknown>) => Promise.resolve(asked)
const links = (scope: ParentNode | null | undefined) => [...(scope?.querySelectorAll('a') ?? [])].map((link) => [plain(link), link.getAttribute('href')])

test('the list names each order by its shop with a photograph, what was ordered, when, its state and its total, under tabs that count every state the visitor has orders in', async () => {
  mine.list = list()
  const page = await shown(<OrdersView locale="vi" address={address({ status: ['x'], page: '0', id: 'ignored' })} />)
  expect(mine.asked).toEqual([{ status: ['x'], page: '0' }])
  expect([...page.querySelectorAll('h1, h2')].map(plain)).toEqual(['Đơn hàng của bạn', 'Mây Tre Lá', 'Vườn Cao Nguyên'])
  expect(links(page.querySelector('nav[aria-label="Lọc đơn theo trạng thái"]'))).toEqual([['Tất cả (12)', '/vi/orders'], ['Chờ xác nhận (11)', '/vi/orders?status=pending'], ['Đã hủy (1)', '/vi/orders?status=cancelled']])
  expect(plain(page.querySelector('a[aria-current=page]'))).toBe('Tất cả (12)')
  const when = timeOf('vi')(placedAt)
  expect(when).toBe('17:40 26/12/2026')
  expect([...page.querySelectorAll('main li li, main ul.divide-y > li')].map(plain)).toEqual([
    `Gian hàngMây Tre LáNón lá cọ đan tay và 1 món khácĐặt lúc ${when} · 3 sản phẩmChờ xác nhậnTổng đơn 234.411 ₫Xem đơn: Mây Tre Lá, Đặt lúc ${when}`,
    `Gian hàngVườn Cao NguyênỚt chỉ thiên tươiĐặt lúc ${when} · 3 sản phẩmĐã hủyTổng đơn 66.589 ₫Xem đơn: Vườn Cao Nguyên, Đặt lúc ${when}`,
  ])
  expect([...page.querySelectorAll('main ul.divide-y img')].map((photo) => [photo.getAttribute('srcset'), photo.getAttribute('alt')])).toEqual([['/catalog/non-la-400.webp 400w, /catalog/non-la-800.webp 800w', 'Ảnh Nón lá cọ đan tay'], ['/catalog/ot-400.webp 400w, /catalog/ot-800.webp 800w', 'Ảnh Ớt chỉ thiên tươi']])
  expect(links(page.querySelector('main ul.divide-y')).map(([, href]) => href)).toEqual(['/vi/orders/detail?id=o1', '/vi/orders/detail?id=o2'])
  expect(links(page.querySelector('nav[aria-label="Phân trang"]'))).toEqual([['Trang sau →', '/vi/orders?page=2']])
  expect([page.querySelectorAll('main').length, [...page.querySelectorAll('a, button')].filter((control) => !control.classList.contains('tap')).length]).toEqual([1, 0])
})

test('a state that was asked for is the current tab and stays in the address of every other page of it', async () => {
  mine.list = list({ orders: [second], status: 'cancelled', page: 2, pages: 3, counts: { pending: 1, cancelled: 21 }, held: 22 })
  const page = await shown(<OrdersView locale="en" address={address({ status: 'cancelled', page: '2' })} />)
  expect(plain(page.querySelector('a[aria-current=page]'))).toBe('Cancelled (21)')
  expect(links(page.querySelector('nav[aria-label="Pages"]'))).toEqual([['← Previous', '/en/orders?status=cancelled'], ['Next →', '/en/orders?status=cancelled&page=3']])
  expect(plain(page.querySelector('main ul.divide-y > li'))).toContain('Ớt chỉ thiên tươi (en)')
})

test.each([
  [list({ orders: [], counts: {}, held: 0, pages: 1 }), 'Bạn chưa có đơn hàng nào', ['/vi']],
  [list({ orders: [], status: 'shipping', pages: 1 }), 'Không có đơn nào ở trạng thái này', ['/vi/orders', '/vi/orders?status=pending', '/vi/orders?status=shipping', '/vi/orders?status=cancelled', '/vi/orders']],
  [{ orders: [], counts: {}, refused: 'role', held: 0, page: 1, pages: 1 }, 'Vai quản trị không mua hàng. Chọn vai Người mua ở thanh phía trên để mua thử.', []],
  [{ refused: 'resting' }, 'Bản demo đang nghỉ, mời bạn quay lại sau.', []],
])('a list with nothing to show says why and where to go', async (answer, said, ways) => {
  mine.list = answer
  const part = (await shown(<OrdersView locale="vi" address={address({})} />)).querySelector('main > div:last-child')!
  expect(plain(part.querySelector('.text-center p, [role=alert], [role=status]'))).toBe(said)
  expect(links(part).map(([, href]) => href)).toEqual(ways)
})

test('an order shows its timeline, its lines with its share of the code, where it goes and how it was paid, and can be cancelled through a dialog that says what comes back', async () => {
  mine.order = { order: { ...first, events: [{ fromStatus: null, toStatus: 'pending', actorRole: 'buyer', note: null, at: placedAt }] }, balanceVnd: 1_699_000 }
  const page = await shown(<OrderView locale="vi" address={address({ id: 'o1', status: 'x' })} />)
  expect(mine.asked).toEqual(['o1'])
  expect([...page.querySelectorAll('h1, h2, h3')].map(plain)).toEqual(['Đơn từ Mây Tre Lá', 'Tiến trình đơn hàng', 'Món đã đặt', 'Mây Tre Lá', 'Giao đến', 'Hủy đơn từ Mây Tre Lá?'])
  expect([...page.querySelectorAll('ol[aria-label="Tiến trình đơn hàng"] > li')].map((step) => [plain(step), step.getAttribute('aria-current')])).toEqual([['Đã đặt hàng17:40 26/12/2026', 'step'], ['Người bán xác nhận', null], ['Đang giao hàng', null], ['Đã giao hàng', null]])
  expect(plain(page.querySelector('section[aria-labelledby=mon-da-dat]'))).toContain('Phí giao hàngMiễn phíGiảm giá (MAY10)−24.589 ₫Tổng đơn này234.411 ₫')
  const sent = page.querySelector('section[aria-labelledby=giao-den]')!
  expect(plain(sent)).toContain('Giao đếnTrần <b>Mây</b>0912 345 6781 ngõ Chợ Mây, HuếĐã trả 234.411 ₫ từ ví demo. Ví đang có 1.699.000 ₫.')
  expect([sent.querySelector('b'), plain(sent.querySelector('button[aria-haspopup=dialog]')), sent.querySelector('dialog')?.hasAttribute('open')]).toEqual([null, 'Hủy đơn này', false])
  expect(plain(sent.querySelector('dialog p'))).toBe('Hàng trở lại kho và 234.411 ₫ trở lại ví demo. Mã MAY10 đã dùng cho lần đặt này không dùng lại được.')
  expect([sent.querySelector('dialog input[type=hidden][name=id]')?.getAttribute('value'), [...sent.querySelectorAll('dialog button')].map(plain)]).toEqual(['o1', ['×', 'Hủy đơn', 'Giữ đơn']])
  expect(links(page.querySelector('nav'))).toEqual([['Trang chủ', '/vi'], ['Đơn hàng', '/vi/orders']])
})

test.each([
  [{ ...second, events: [{ toStatus: 'pending', actorRole: 'buyer', at: placedAt }, { toStatus: 'cancelled', actorRole: 'buyer', at: placedAt }] }, 'Đã hoàn 66.589 ₫ vào ví demo. Ví đang có 2.000.000 ₫.', 'Đơn này đã hủy. Hàng đã trở lại kho.', ['Đã đặt hàng17:40 26/12/2026', 'Đã hủy17:40 26/12/2026 · Bạn đã hủy đơn này.']],
  [{ ...first, paymentMethod: 'cod', paymentStatus: 'unpaid', status: 'shipping', cancellable: false, events: [] }, 'Trả 234.411 ₫ bằng tiền mặt khi nhận hàng.Đơn đang giao hoặc đã giao nên không hủy được nữa.', undefined, ['Đã đặt hàng', 'Người bán xác nhận', 'Đang giao hàng', 'Đã giao hàng']],
])('an order that can no longer be cancelled has no cancel button and says where it stands', async (order, said, alert, steps) => {
  mine.order = { order, balanceVnd: 2_000_000 }
  const page = await shown(<OrderView locale="vi" address={address({ id: 'o2' })} />)
  expect([page.querySelector('dialog'), page.querySelector('button'), plain(page.querySelector('[role=status]'))]).toEqual([null, null, alert])
  expect(plain(page.querySelector('section[aria-labelledby=giao-den]'))).toContain(said)
  expect([...page.querySelectorAll('ol[aria-label="Tiến trình đơn hàng"] > li')].map(plain)).toEqual(steps)
})

test.each([[undefined], [{ order: undefined }], [{ refused: 'resting' }]])('an id that leads to no order of the visitor\'s, %j, gets the page that says so', async (answer) => {
  mine.order = answer
  const page = await shown(<OrderView locale="vi" address={address({ id: ['a', 'b'] })} />)
  expect([page.querySelectorAll('main').length, plain(page.querySelector('h1')), page.querySelector('a')?.getAttribute('href')]).toEqual([1, 'Không tìm thấy đơn hàng này', '/vi'])
})
