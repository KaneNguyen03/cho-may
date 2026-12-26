import { beforeEach, expect, test, vi } from 'vitest'
import { placeOrder, readCheckout } from '../../server/data/checkout'
import { readVouchers } from '../../server/data/vouchers'
import { readOrders } from '../../server/data/orders'
import { readWallet } from '../../server/data/wallet'
import { myCheckout, myOrders, orderAsShown, seenAs, type Priced } from './mine'

const actor = { sandboxId: 'mine', userId: 'me', role: 'buyer' as const, shopId: null }
vi.mock('../../server/auth/actor', () => ({ getActor: async () => actor, orResting: (work: () => unknown) => work() }))
vi.mock('../../server/data/address', () => ({ readAddress: vi.fn(async () => ({ address: { recipient: 'Tôi' } })) }))
vi.mock('../../server/data/checkout', () => ({ readCheckout: vi.fn(), placeOrder: vi.fn(async () => ({ checkout: { id: 'the-first' } })), seenAs: (shown: unknown) => `the mark of ${JSON.stringify(shown)}` }))
vi.mock('../../server/data/orders', () => ({ readOrders: vi.fn(async () => ({ orders: [{ paymentMethod: 'cod' }], counts: { pending: 2, cancelled: 1 } })) }))
vi.mock('../../server/data/vouchers', () => ({ readVouchers: vi.fn(async () => ({ vouchers: [{ code: 'MAY10' }] })) }))
vi.mock('../../server/data/wallet', () => ({ readWallet: vi.fn(async () => ({ balanceVnd: 1_890_000, entries: [] })) }))

const line = { slug: 'non-la-co-dan-tay', title: 'Nón lá cọ đan tay', titleEn: null, photo: 'non-la', alt: '', quantity: 2, unitPriceVnd: 95_000, lineTotalVnd: 190_000 }
const sums = { subtotalVnd: 190_000, discountVnd: 0, shippingVnd: 0, totalVnd: 190_000 }
const bill: Priced = { shops: [{ shop: 'may-tre-la', shopName: 'Mây Tre Lá', ...sums, lines: [line] }], ...sums }
const address = { recipient: 'Tôi', phone: '0912 345 678', line: '1 ngõ Chợ Mây', province: 'Huế' }
const pressed = (seen: string, code = '') => ({ key: 'the-key', payment: 'cod', seen, code, address })
const shows = (now: unknown) => vi.mocked(readCheckout).mockResolvedValue(now as Awaited<ReturnType<typeof readCheckout>>)

beforeEach(() => void vi.clearAllMocks())

test('a press is handed to placeOrder with its key, payment method, address, mark and code, and nothing is priced or compared outside its transaction', async () => {
  expect(await orderAsShown(actor, pressed('the-mark'))).toEqual({ checkout: { id: 'the-first' } })
  expect(await orderAsShown(actor, pressed('the-mark', 'MAY10'))).toEqual({ checkout: { id: 'the-first' } })
  expect(vi.mocked(placeOrder).mock.calls).toEqual([[actor, { key: 'the-key', payment: 'cod', address, seen: 'the-mark', code: undefined }], [actor, { key: 'the-key', payment: 'cod', address, seen: 'the-mark', code: 'MAY10' }]])
  expect(readCheckout).not.toHaveBeenCalled()
})

test('the page of a cart that can be ordered gets the mark of its bill and a key of its own for every rendering; one that cannot gets neither', async () => {
  shows(bill)
  const [first, second] = [await myCheckout(' may10 '), await myCheckout()]
  expect(vi.mocked(readCheckout).mock.calls).toEqual([[actor, { code: ' may10 ' }], [actor, { code: undefined }]])
  expect(first).toMatchObject({ ready: { bill, balanceVnd: 1_890_000, address: { recipient: 'Tôi' }, vouchers: [{ code: 'MAY10' }], seen: seenAs(bill) } })
  const keys = [first, second].map((each) => ('ready' in each ? each.ready?.press : undefined))
  expect(keys[0]).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/)
  expect(keys[1]).not.toBe(keys[0])
  shows({ shops: [], blocked: 'empty' })
  expect(await myCheckout()).toEqual({ bill: { shops: [], blocked: 'empty' }, ready: undefined, placed: 3 })
  shows({ shops: [], blocked: 'soldOut' })
  expect(await myCheckout()).toEqual({ bill: { shops: [], blocked: 'soldOut' }, ready: undefined, placed: 0 })
  expect([vi.mocked(readWallet).mock.calls.length, vi.mocked(readVouchers).mock.calls.length, vi.mocked(readOrders).mock.calls.length]).toEqual([2, 2, 1])
})

test.each([undefined, '', 'khong-co', ['a', 'b'], "' or 1=1 --", '00000000-0000-0000-0000-00000000000', 'x'.repeat(5000), { id: 1 }])('an id in the address that is not one, %j, reaches no query', async (id) => {
  expect(await myOrders(id)).toBeUndefined()
  expect(readOrders).not.toHaveBeenCalled()
})

test('the orders of a checkout are asked for the actor of the session by that id alone, and the wallet is read only for an order it paid', async () => {
  const id = '3f2a9c1b-5d4e-4f6a-8b7c-9d0e1f2a3b4c'
  expect(await myOrders(id)).toMatchObject({ orders: [{ paymentMethod: 'cod' }], balanceVnd: undefined })
  expect(readOrders).toHaveBeenCalledExactlyOnceWith(actor, { checkout: id })
  expect(readWallet).not.toHaveBeenCalled()
  vi.mocked(readOrders).mockResolvedValueOnce({ orders: [{ paymentMethod: 'wallet' }] } as Awaited<ReturnType<typeof readOrders>>)
  expect(await myOrders(id)).toMatchObject({ balanceVnd: 1_890_000 })
})
