import { refresh } from 'next/cache'
import { beforeEach, expect, test, vi } from 'vitest'
import { cancelOrder } from '../../server/data/orders'
import { writeReview } from '../../server/data/reviews'
import { changeCart } from '../cart/actions'
import { cancel, rate } from './actions'

vi.mock('next/cache', () => ({ refresh: vi.fn() }))
vi.mock('../../server/auth/actor', () => ({
  getActor: async () => 'the actor of the session',
  orResting: async (work: () => Promise<unknown>) => work().catch(() => ({ refused: 'resting' })),
}))
vi.mock('../../server/data/orders', () => ({ cancelOrder: vi.fn() }))
vi.mock('../../server/data/reviews', () => ({ writeReview: vi.fn(), longestReview: 500 }))
vi.mock('../../server/data', () => ({ templateCatalogWith: vi.fn() }))
vi.mock('../../server/data/cart', () => ({ addToCart: vi.fn(), removeFromCart: vi.fn(), setQuantity: vi.fn() }))
vi.mock('../../server/data/users', () => ({ enterAs: vi.fn(), readVisitor: vi.fn() }))

const sent = (id: string | Blob, more: Record<string, string> = {}) => {
  const form = new FormData()
  for (const [name, value] of Object.entries({ id, ...more })) form.set(name, value)
  return form
}

beforeEach(() => void vi.clearAllMocks())

test('a cancel hands on the actor of the session and the id of the form, cut to 40 characters, and nothing else; the page is then read again', async () => {
  vi.mocked(cancelOrder).mockResolvedValue({ cancelled: 'the-order' })
  expect(await cancel({}, sent('the-order', { buyer: 'another', sandbox: 'another', refund: '999' }))).toEqual({})
  expect(await cancel({}, sent('x'.repeat(5_000)))).toEqual({})
  expect(await cancel({}, sent(new Blob(['x'])))).toEqual({})
  expect(vi.mocked(cancelOrder).mock.calls).toEqual([['the actor of the session', { id: 'the-order' }], ['the actor of the session', { id: 'x'.repeat(40) }], ['the actor of the session', { id: '' }]])
  expect(refresh).toHaveBeenCalledTimes(3)
})

test.each([
  ['state', 'state', 1],
  ['missing', 'missing', 1],
  ['limit', 'limit', 1],
  ['nobody', 'nobody', 1],
  ['invalid', 'unavailable', 0],
] as const)('a cancel refused as %s says %s', async (refused, said, asksThePageAgain) => {
  vi.mocked(cancelOrder).mockResolvedValue({ refused })
  expect(await cancel({}, sent('the-order'))).toEqual({ refused: said })
  expect(refresh).toHaveBeenCalledTimes(asksThePageAgain)
})

test('a cancel whose outcome is not known says so and leaves the page as it is', async () => {
  vi.mocked(cancelOrder).mockRejectedValue(new Error('connection lost'))
  expect(await cancel({}, sent('the-order'))).toEqual({ refused: 'unsure' })
  expect(refresh).not.toHaveBeenCalled()
})

test.each([undefined, null, 'id=x', 1, {}, [], { get: 'not a function' }])('a cancel or a cart change that is not a form, %j, is refused in words before anything reads it, and asks nothing', async (notAForm) => {
  expect([await cancel({}, notAForm as never), await changeCart({}, notAForm as never)]).toEqual([{ refused: 'unavailable' }, { refused: 'unavailable' }])
  expect([vi.mocked(cancelOrder).mock.calls.length, vi.mocked(refresh).mock.calls.length]).toEqual([0, 0])
})

const rated = (fields: Record<string, string | Blob>) => {
  const form = new FormData()
  for (const [name, value] of Object.entries(fields)) form.set(name, value)
  return form
}

test('a rating hands on the actor of the session, the line cut to 40 characters, the stars as a whole number and the words cut short, and nothing else; the page is then read again', async () => {
  vi.mocked(writeReview).mockResolvedValue({ product: 'non-la' })
  expect(await rate({}, rated({ item: 'the-line', rating: '4', body: 'Đẹp.', author: 'another', product: 'another', status: 'hidden' }))).toEqual({})
  expect(await rate({}, rated({ item: 'x'.repeat(5_000), rating: '5', body: 'y'.repeat(9_000) }))).toEqual({})
  expect(vi.mocked(writeReview).mock.calls).toEqual([
    ['the actor of the session', { item: 'the-line', rating: 4, body: 'Đẹp.' }],
    ['the actor of the session', { item: 'x'.repeat(40), rating: 5, body: 'y'.repeat(4_000) }],
  ])
  expect(refresh).toHaveBeenCalledTimes(2)
})

test.each(['', '0', '6', '4.5', '05', '5 ', '1e0', '٣', 'five'])('stars typed as %j are no stars: the data layer is handed no number, and a file sent as stars or words is read as nothing', async (rating) => {
  vi.mocked(writeReview).mockResolvedValue({ refused: 'invalid', fields: ['rating'] })
  expect(await rate({}, rated({ item: 'the-line', rating, body: new Blob(['x']) }))).toEqual({ refused: 'invalid', typed: { rating: rating.slice(0, 2), body: '' } })
  expect(vi.mocked(writeReview).mock.calls).toEqual([['the actor of the session', { item: 'the-line', rating: Number.NaN, body: '' }]])
  expect(refresh).not.toHaveBeenCalled()
})

test.each(['early', 'reviewed', 'own', 'missing', 'limit', 'full', 'nobody', 'role'] as const)('a rating refused as %s says so, keeps what was typed and reads the page again; one whose outcome is not known says that and leaves the page', async (refused) => {
  vi.mocked(writeReview).mockResolvedValue({ refused })
  const typed = { rating: '3', body: 'Tạm được.' }
  expect(await rate({}, rated({ item: 'the-line', ...typed }))).toEqual({ refused, typed })
  expect(refresh).toHaveBeenCalledTimes(1)
  vi.mocked(writeReview).mockRejectedValue(new Error('connection lost'))
  expect(await rate({}, rated({ item: 'the-line', ...typed }))).toEqual({ refused: 'unsure', typed })
  expect([await rate({}, null as never), vi.mocked(refresh).mock.calls.length]).toEqual([{ refused: 'unavailable' }, 1])
})
