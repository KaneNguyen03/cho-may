import { refresh } from 'next/cache'
import { beforeEach, expect, test, vi } from 'vitest'
import { moveOrder } from '../../server/data/orders'
import { sendMove } from './actions'

vi.mock('next/cache', () => ({ refresh: vi.fn() }))
vi.mock('next/navigation', () => ({ redirect: vi.fn() }))
vi.mock('../../server/auth/actor', () => ({
  getActor: async () => 'the actor of the session',
  orResting: async (work: () => Promise<unknown>) => work().catch(() => ({ refused: 'resting' })),
}))
vi.mock('../../server/data/orders', () => ({ moveOrder: vi.fn(), longestReason: 200 }))
vi.mock('../../server/data/products', () => ({ createProduct: vi.fn(), deleteProduct: vi.fn(), saveProduct: vi.fn(), showOrHide: vi.fn() }))
vi.mock('../../server/data/shops', () => ({ openShop: vi.fn(), saveShop: vi.fn() }))

const sent = (fields: Record<string, string | Blob>) => {
  const form = new FormData()
  for (const [name, value] of Object.entries(fields)) form.set(name, value)
  return form
}

beforeEach(() => void vi.clearAllMocks())

test('a move hands on the actor of the session, the order and the move, each cut short, and a reason only with a cancel; the page is then read again', async () => {
  vi.mocked(moveOrder).mockImplementation(async (_, typed) => ({ moved: (typed as { to: 'confirmed' }).to }))
  expect(await sendMove({}, sent({ id: 'the-order', to: 'confirmed', reason: 'not asked for', shop: 'another', status: 'delivered' }))).toEqual({ done: 'confirmed' })
  expect(await sendMove({}, sent({ id: 'x'.repeat(5_000), to: 'cancelled', reason: 'y'.repeat(9_000) }))).toEqual({ done: 'cancelled' })
  expect(await sendMove({}, sent({ id: new Blob(['x']), to: 'z'.repeat(50) }))).toEqual({ done: 'z'.repeat(12) })
  expect(vi.mocked(moveOrder).mock.calls).toEqual([
    ['the actor of the session', { id: 'the-order', to: 'confirmed' }],
    ['the actor of the session', { id: 'x'.repeat(40), to: 'cancelled', reason: 'y'.repeat(1_600) }],
    ['the actor of the session', { id: '', to: 'z'.repeat(12) }],
  ])
  expect(refresh).toHaveBeenCalledTimes(3)
})

test.each([
  [{ refused: 'state' }, 'state', 1],
  [{ refused: 'missing' }, 'missing', 1],
  [{ refused: 'limit' }, 'limit', 1],
  [{ refused: 'nobody' }, 'nobody', 1],
  [{ refused: 'invalid', fields: ['reason'] }, 'reason', 0],
  [{ refused: 'invalid', fields: ['id'] }, 'unavailable', 0],
] as const)('a move answered %j says %s and keeps the reason that was typed', async (answer, said, asksThePageAgain) => {
  vi.mocked(moveOrder).mockResolvedValue(answer as never)
  expect(await sendMove({}, sent({ id: 'the-order', to: 'cancelled', reason: 'Hết hàng.' }))).toEqual({ refused: said, typed: { reason: 'Hết hàng.' } })
  expect(refresh).toHaveBeenCalledTimes(asksThePageAgain)
})

test('a move whose outcome is not known says so and leaves the page as it is; what is not a form is refused before anything reads it', async () => {
  vi.mocked(moveOrder).mockRejectedValue(new Error('connection lost'))
  expect(await sendMove({}, sent({ id: 'the-order', to: 'shipping' }))).toEqual({ refused: 'unsure', typed: { reason: '' } })
  expect([await sendMove({}, undefined as never), await sendMove({}, 'to=confirmed' as never)]).toEqual([{ refused: 'unavailable' }, { refused: 'unavailable' }])
  expect([vi.mocked(moveOrder).mock.calls.length, vi.mocked(refresh).mock.calls.length]).toEqual([1, 0])
})
