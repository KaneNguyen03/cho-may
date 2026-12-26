import { beforeEach, expect, test, vi } from 'vitest'
import { placeOrder, readCheckout } from '../../server/data/checkout'
import { readOrders } from '../../server/data/orders'
import { readWallet } from '../../server/data/wallet'
import { myCheckout, myOrders, orderAsShown, seenAs, type Priced } from './mine'

const actor = { sandboxId: 'mine', userId: 'me', role: 'buyer' as const, shopId: null }
vi.mock('../../server/auth/actor', () => ({ getActor: async () => actor, orResting: (work: () => unknown) => work() }))
vi.mock('../../server/data/address', () => ({ readAddress: vi.fn(async () => ({ address: { recipient: 'Tôi' } })) }))
vi.mock('../../server/data/checkout', () => ({ readCheckout: vi.fn(), placeOrder: vi.fn(async () => ({ checkout: { id: 'the-first' } })) }))
vi.mock('../../server/data/orders', () => ({ readOrders: vi.fn(async () => ({ orders: [{ paymentMethod: 'cod' }] })) }))
vi.mock('../../server/data/wallet', () => ({ readWallet: vi.fn(async () => ({ balanceVnd: 1_890_000, entries: [] })) }))

const line = { slug: 'non-la-co-dan-tay', title: 'Nón lá cọ đan tay', titleEn: null, photo: 'non-la', alt: '', quantity: 2, unitPriceVnd: 95_000, lineTotalVnd: 190_000 }
const sums = { subtotalVnd: 190_000, discountVnd: 0, shippingVnd: 0, totalVnd: 190_000 }
const bill: Priced = { shops: [{ shop: 'may-tre-la', shopName: 'Mây Tre Lá', ...sums, lines: [line] }], ...sums }
const withLine = (changes: Partial<typeof line>): Priced => ({ ...bill, shops: [{ ...bill.shops[0], lines: [{ ...line, ...changes }] }] })
const address = { recipient: 'Tôi', phone: '0912 345 678', line: '1 ngõ Chợ Mây', province: 'Huế' }
const pressed = (seen: string) => ({ key: 'the-key', payment: 'cod', seen, address })
const shows = (now: unknown) => vi.mocked(readCheckout).mockResolvedValue(now as Awaited<ReturnType<typeof readCheckout>>)

beforeEach(() => void vi.clearAllMocks())

test('a cart that still prices as the page showed it is ordered, and placeOrder is handed the key, the payment method and the address only', async () => {
  shows(bill)
  expect(await orderAsShown(actor, pressed(seenAs(bill)))).toEqual({ checkout: { id: 'the-first' } })
  expect(placeOrder).toHaveBeenCalledExactlyOnceWith(actor, { key: 'the-key', payment: 'cod', address })
})

test.each([
  ['a quantity', withLine({ quantity: 3, lineTotalVnd: 285_000 })],
  ['a price', withLine({ unitPriceVnd: 90_000, lineTotalVnd: 180_000 })],
  ['a fee', { ...bill, shippingVnd: 15_000 }],
  ['the total', { ...bill, totalVnd: 190_001 }],
  ['a second shop', { ...bill, shops: [...bill.shops, { ...bill.shops[0], shop: 'huong-moc' }] }],
])('a cart in which %s changed since the page was shown is refused as changed, and nothing is ordered', async (_, now) => {
  shows(now)
  expect(seenAs(now)).not.toBe(seenAs(bill))
  expect(await orderAsShown(actor, pressed(seenAs(bill)))).toEqual({ refused: 'changed' })
  expect(placeOrder).not.toHaveBeenCalled()
})

test.each(['', 'x', seenAs(bill).toUpperCase(), 'a'.repeat(5000)])('a mark the server did not make, %j, is refused as changed', async (seen) => {
  shows(bill)
  expect(await orderAsShown(actor, pressed(seen))).toEqual({ refused: 'changed' })
  expect(placeOrder).not.toHaveBeenCalled()
})

test.each([{ shops: [], blocked: 'empty' }, { shops: [], blocked: 'soldOut' }, { shops: [], refused: 'nobody' }])(
  'a cart that cannot be ordered now, %j, is left to placeOrder, which writes nothing for it and answers a key used before with its first order',
  async (now) => {
    shows(now)
    expect(await orderAsShown(actor, pressed(seenAs(bill)))).toEqual({ checkout: { id: 'the-first' } })
    expect(placeOrder).toHaveBeenCalledOnce()
  },
)

test('the page of a cart that can be ordered gets the mark of its bill and a key of its own for every rendering; one that cannot gets neither', async () => {
  shows(bill)
  const [first, second] = [await myCheckout(), await myCheckout()]
  expect(first).toMatchObject({ ready: { bill, balanceVnd: 1_890_000, address: { recipient: 'Tôi' }, seen: seenAs(bill) } })
  const keys = [first, second].map((each) => ('ready' in each ? each.ready?.press : undefined))
  expect(keys[0]).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/)
  expect(keys[1]).not.toBe(keys[0])
  shows({ shops: [], blocked: 'empty' })
  expect(await myCheckout()).toEqual({ bill: { shops: [], blocked: 'empty' }, ready: undefined })
  expect(readWallet).toHaveBeenCalledTimes(2)
})

test.each([undefined, '', 'khong-co', ['a', 'b'], "' or 1=1 --", '00000000-0000-0000-0000-00000000000', 'x'.repeat(5000), { id: 1 }])('an id in the address that is not one, %j, reaches no query', async (id) => {
  expect(await myOrders(id)).toBeUndefined()
  expect(readOrders).not.toHaveBeenCalled()
})

test('the orders of a checkout are asked for the actor of the session by that id alone, and the wallet is read only for an order it paid', async () => {
  const id = '3f2a9c1b-5d4e-4f6a-8b7c-9d0e1f2a3b4c'
  expect(await myOrders(id)).toEqual({ orders: [{ paymentMethod: 'cod' }], balanceVnd: undefined })
  expect(readOrders).toHaveBeenCalledExactlyOnceWith(actor, { checkout: id })
  expect(readWallet).not.toHaveBeenCalled()
  vi.mocked(readOrders).mockResolvedValueOnce({ orders: [{ paymentMethod: 'wallet' }] } as Awaited<ReturnType<typeof readOrders>>)
  expect(await myOrders(id)).toMatchObject({ balanceVnd: 1_890_000 })
})
