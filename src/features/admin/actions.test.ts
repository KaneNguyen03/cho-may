import { refresh } from 'next/cache'
import { beforeEach, expect, test, vi } from 'vitest'
import { reactivateUser, suspendUser, type UserAnswer } from '../../server/data/users'
import { moveProduct } from '../../server/data/products'
import { hideReview } from '../../server/data/reviews'
import { moveShop } from '../../server/data/shops'
import { change } from './actions'
import { administers } from './mine'

const held = vi.hoisted(() => ({ actor: undefined as unknown, resting: false }))

vi.mock('next/cache', () => ({ refresh: vi.fn() }))
vi.mock('../../server/auth/actor', () => ({
  getActor: async () => {
    if (held.resting) throw new Error('the database rests')
    return held.actor
  },
  orResting: async (work: () => Promise<unknown>) => work().catch(() => ({ refused: 'resting' })),
}))
vi.mock('../../server/data/audit', () => ({ longestDetail: 200, auditToAPage: 20, readAudit: vi.fn() }))
vi.mock('../../server/data/users', () => ({ suspendUser: vi.fn(), reactivateUser: vi.fn(), readUsers: vi.fn() }))
vi.mock('../../server/data/products', () => ({ moveProduct: vi.fn(), readQueue: vi.fn(), readForReview: vi.fn() }))
vi.mock('../../server/data/reviews', () => ({ hideReview: vi.fn(), readRatings: vi.fn() }))
vi.mock('../../server/data/shops', () => ({ moveShop: vi.fn(), readShops: vi.fn(), countWaiting: vi.fn() }))

const sent = (fields: Record<string, string | Blob>) => {
  const form = new FormData()
  for (const [name, value] of Object.entries(fields)) form.set(name, value)
  return form
}

beforeEach(() => {
  vi.clearAllMocks()
  Object.assign(held, { actor: 'the actor of the session', resting: false })
})

test.each([
  [{ sandboxId: 's', userId: 'u', role: 'admin', shopId: null }, true],
  [{ sandboxId: 's', userId: 'u', role: 'seller', shopId: 'shop' }, false],
  [{ sandboxId: 's', userId: 'u', role: 'buyer', shopId: null }, false],
  [undefined, false],
])('the admin area is for a session whose actor is %j: %j', async (actor, allowed) => {
  held.actor = actor
  expect(await administers()).toBe(allowed)
})

test('when the session cannot be read the admin area is for nobody, whoever asks', async () => {
  Object.assign(held, { actor: { sandboxId: 's', userId: 'u', role: 'admin', shopId: null }, resting: true })
  expect(await administers()).toBe(false)
})

test('a change hands on the actor of the session, the account and, for a suspension only, the reason, each cut short; the page is then read again', async () => {
  vi.mocked(suspendUser).mockResolvedValue({ user: 'u', status: 'suspended' })
  vi.mocked(reactivateUser).mockResolvedValue({ user: 'u', status: 'active' })
  expect(await change({}, sent({ do: 'suspend', user: 'the-user', reason: 'why', actor: 'another', sandbox: 'another' }))).toEqual({ done: 'suspend' })
  expect(await change({}, sent({ do: 'suspend', user: 'x'.repeat(5_000), reason: 'y'.repeat(9_000) }))).toEqual({ done: 'suspend' })
  expect(await change({}, sent({ do: 'reactivate', user: new Blob(['x']), reason: 'not asked for' }))).toEqual({ done: 'reactivate' })
  expect(vi.mocked(suspendUser).mock.calls).toEqual([
    ['the actor of the session', { user: 'the-user', reason: 'why' }],
    ['the actor of the session', { user: 'x'.repeat(40), reason: 'y'.repeat(1_600) }],
  ])
  expect(vi.mocked(reactivateUser).mock.calls).toEqual([['the actor of the session', { user: '' }]])
  expect(refresh).toHaveBeenCalledTimes(3)
})

test('each change of moderation hands on the actor of the session and only the fields of its own form, each cut short, and is said by the name of what was done', async () => {
  vi.mocked(moveProduct).mockResolvedValue({ product: 'p', status: 'active' })
  vi.mocked(moveShop).mockResolvedValue({ shop: 's', status: 'active' })
  vi.mocked(hideReview).mockResolvedValue({ review: 'r', status: 'hidden' })
  const form = { product: 'p'.repeat(500), seen: 's'.repeat(500), shop: 'h'.repeat(500), review: 'r'.repeat(500), reason: 'why', actor: 'another', to: 'active' }
  for (const what of ['approve', 'reject', 'takeDown', 'openShop', 'rejectShop', 'suspendShop', 'hideRating']) expect(await change({}, sent({ ...form, do: what }))).toEqual({ done: what })
  const [product, seen, shop] = ['p'.repeat(120), 's'.repeat(64), 'h'.repeat(120)]
  expect(vi.mocked(moveProduct).mock.calls).toEqual([
    ['the actor of the session', { product, seen, to: 'active' }],
    ['the actor of the session', { product, seen, to: 'rejected', reason: 'why' }],
    ['the actor of the session', { product, seen, to: 'rejected', reason: 'why' }],
  ])
  expect(vi.mocked(moveShop).mock.calls).toEqual([
    ['the actor of the session', { shop, to: 'active' }],
    ['the actor of the session', { shop, to: 'rejected', reason: 'why' }],
    ['the actor of the session', { shop, to: 'suspended', reason: 'why' }],
  ])
  expect(vi.mocked(hideReview).mock.calls).toEqual([['the actor of the session', { review: 'r'.repeat(40), reason: 'why' }]])
  vi.mocked(moveProduct).mockResolvedValue({ refused: 'changed' })
  expect(await change({}, sent({ ...form, do: 'approve' }))).toEqual({ refused: 'changed', typed: { reason: 'why' } })
  expect(refresh).toHaveBeenCalledTimes(8)
})

const refusals: [UserAnswer, string, number][] = [
  [{ refused: 'missing' }, 'missing', 1],
  [{ refused: 'self' }, 'self', 1],
  [{ refused: 'state' }, 'state', 1],
  [{ refused: 'limit' }, 'limit', 1],
  [{ refused: 'spent' }, 'spent', 1],
  [{ refused: 'invalid', fields: ['reason'] }, 'reason', 0],
  [{ refused: 'invalid', fields: ['user'] }, 'missing', 0],
]

test.each(refusals)('an answer of %j is said as %j, with what was typed kept for the form', async (answer, said, read) => {
  vi.mocked(suspendUser).mockResolvedValue(answer)
  expect(await change({}, sent({ do: 'suspend', user: 'u', reason: 'why' }))).toEqual({ refused: said, typed: { reason: 'why' } })
  expect(refresh).toHaveBeenCalledTimes(read)
})

test('a press that names no change, or is no form, reaches no function; a failure is said as unsure, never thrown', async () => {
  for (const what of ['delete', '', 'suspend ', 'toString', 'constructor', '__proto__']) expect(await change({}, sent({ do: what, user: 'u', reason: 'why' }))).toEqual({ refused: 'missing' })
  expect(await change({}, 'not a form' as never)).toEqual({ refused: 'missing' })
  expect([vi.mocked(suspendUser).mock.calls, vi.mocked(reactivateUser).mock.calls]).toEqual([[], []])
  vi.mocked(suspendUser).mockRejectedValue(new Error('the database rests'))
  expect(await change({}, sent({ do: 'suspend', user: 'u', reason: 'why' }))).toEqual({ refused: 'unsure', typed: { reason: 'why' } })
  expect(refresh).not.toHaveBeenCalled()
})
