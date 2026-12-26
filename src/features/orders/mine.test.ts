import { beforeEach, expect, test, vi } from 'vitest'
import { readOrder, readOrders } from '../../server/data/orders'
import { readWallet } from '../../server/data/wallet'
import { myOrder, myOrderCount, myOrderList } from './mine'

const actor = { sandboxId: 'mine', userId: 'me', role: 'buyer' as const, shopId: null }
vi.mock('../../server/auth/actor', () => ({ getActor: async () => actor, orResting: (work: () => unknown) => work() }))
vi.mock('../../server/data/orders', () => ({ ordersToAPage: 10, readOrder: vi.fn(), readOrders: vi.fn(async () => ({ orders: ['a page'], counts: { pending: 21, cancelled: 2 } })) }))
vi.mock('../../server/data/wallet', () => ({ readWallet: vi.fn(async () => ({ balanceVnd: 1_890_000, entries: [] })) }))

beforeEach(() => void vi.clearAllMocks())

test.each([
  [{}, { status: undefined, page: 1 }, 3],
  [{ status: 'pending', page: '2' }, { status: 'pending', page: 2 }, 3],
  [{ status: 'cancelled', page: '1' }, { status: 'cancelled', page: 1 }, 1],
  [{ status: 'paid', page: 'x' }, { status: undefined, page: 1 }, 3],
  [{ status: ['pending', 'cancelled'], page: ['2', '3'] }, { status: undefined, page: 1 }, 3],
  [{ status: "pending' or true --", page: '-1' }, { status: undefined, page: 1 }, 3],
  [{ status: 'PENDING', page: '1.5' }, { status: undefined, page: 1 }, 3],
  [{ status: { toString: 'pending' }, page: '0' }, { status: undefined, page: 1 }, 3],
  [{ page: '99999999999999999999' }, { status: undefined, page: 1 }, 3],
])('the state and the page in the address, %j, reach the data layer only as one of the five states and a whole number from 1 to 1000', async (asked, cleaned, pages) => {
  expect(await myOrderList(asked)).toMatchObject({ orders: ['a page'], held: 23, pages, ...cleaned })
  expect(readOrders).toHaveBeenCalledExactlyOnceWith(actor, cleaned)
})

test('a page past the last one shows the last one', async () => {
  expect(await myOrderList({ page: '1000', status: 'pending' })).toMatchObject({ page: 3, pages: 3, status: 'pending' })
  expect(vi.mocked(readOrders).mock.calls).toEqual([[actor, { status: 'pending', page: 1_000 }], [actor, { status: 'pending', page: 3 }]])
})

test.each([undefined, '', 'khong-co', ['a', 'b'], "' or 1=1 --", '00000000-0000-0000-0000-00000000000', 'x'.repeat(5000), { id: 1 }])('an order id in the address that is not one, %j, reaches no query', async (id) => {
  expect(await myOrder(id)).toBeUndefined()
  expect(readOrder).not.toHaveBeenCalled()
})

test('an order is asked for the actor of the session by its id alone, and the wallet is read only for an order it paid', async () => {
  const id = '3f2a9c1b-5d4e-4f6a-8b7c-9d0e1f2a3b4c'
  vi.mocked(readOrder).mockResolvedValueOnce({ order: { paymentMethod: 'cod' } } as Awaited<ReturnType<typeof readOrder>>)
  expect(await myOrder(id)).toEqual({ order: { paymentMethod: 'cod' }, balanceVnd: undefined })
  expect(readOrder).toHaveBeenCalledExactlyOnceWith(actor, { id })
  expect(readWallet).not.toHaveBeenCalled()
  vi.mocked(readOrder).mockResolvedValueOnce({ order: { paymentMethod: 'wallet' } } as Awaited<ReturnType<typeof readOrder>>)
  expect(await myOrder(id)).toMatchObject({ balanceVnd: 1_890_000 })
  vi.mocked(readOrder).mockResolvedValueOnce({ refused: 'missing' })
  expect(await myOrder(id)).toEqual({ order: undefined, balanceVnd: undefined })
})

test('the count of a visitor\'s orders adds up every state', async () => {
  expect(await myOrderCount()).toBe(23)
})
