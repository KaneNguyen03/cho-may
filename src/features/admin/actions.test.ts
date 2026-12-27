import { refresh } from 'next/cache'
import { beforeEach, expect, test, vi } from 'vitest'
import { changeCategory } from '../../server/data/categories'
import { moveOrder } from '../../server/data/orders'
import { moveProduct } from '../../server/data/products'
import { hideReview } from '../../server/data/reviews'
import { moveShop } from '../../server/data/shops'
import { reactivateUser, suspendUser, type UserAnswer } from '../../server/data/users'
import { changeVoucher } from '../../server/data/vouchers'
import { change, write } from './actions'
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
vi.mock('../../server/data/categories', () => ({ changeCategory: vi.fn(), readCategories: vi.fn() }))
vi.mock('../../server/data/vouchers', () => ({ changeVoucher: vi.fn(), readAllVouchers: vi.fn() }))
vi.mock('../../server/data/orders', () => ({ moveOrder: vi.fn(), readAllOrders: vi.fn() }))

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

test('a cancel, a move or a delete of a category and a code switched off each hand on the actor of the session and only the fields of their own form, cut short', async () => {
  vi.mocked(moveOrder).mockResolvedValue({ moved: 'cancelled' })
  vi.mocked(changeCategory).mockResolvedValue({ category: 'c' })
  vi.mocked(changeVoucher).mockResolvedValue({ code: 'MAY10' })
  const form = { order: 'o'.repeat(500), category: 'c'.repeat(500), code: 'm'.repeat(500), reason: 'why', name: 'not asked for', to: 'delivered', actor: 'another' }
  for (const what of ['cancelOrder', 'moveUp', 'moveDown', 'deleteCategory', 'switchOff']) expect(await change({}, sent({ ...form, do: what }))).toEqual({ done: what })
  expect(vi.mocked(moveOrder).mock.calls).toEqual([['the actor of the session', { id: 'o'.repeat(40), to: 'cancelled', reason: 'why' }]])
  expect(vi.mocked(changeCategory).mock.calls.map(([actor, typed]) => [actor, typed])).toEqual(['up', 'down', 'delete'].map((what) => ['the actor of the session', { do: what, category: 'c'.repeat(130) }]))
  expect(vi.mocked(changeVoucher).mock.calls).toEqual([['the actor of the session', { do: 'disable', code: 'm'.repeat(40) }]])
  vi.mocked(moveOrder).mockResolvedValue({ refused: 'invalid', fields: ['reason'] })
  expect(await change({}, sent({ ...form, do: 'cancelOrder' }))).toEqual({ refused: 'reason', typed: { reason: 'why' } })
  expect(refresh).toHaveBeenCalledTimes(5)
})

test('a typed form hands on the actor of the session and its own fields, cut short, an amount read as the digits typed; a refusal comes back with its fields and with what was typed', async () => {
  vi.mocked(changeCategory).mockResolvedValue({ category: 'c' })
  vi.mocked(changeVoucher).mockResolvedValue({ code: 'TET2027' })
  expect(await write({}, sent({ do: 'newCategory', name: 'n'.repeat(900), category: 'not asked for' }))).toEqual({ done: 'newCategory' })
  expect(await write({}, sent({ do: 'renameCategory', category: 'c'.repeat(500), name: 'Quà Tết', actor: 'another' }))).toEqual({ done: 'renameCategory' })
  const code = { code: 'tet2027', kind: 'percent', value: '15', maxDiscountVnd: '', minSpendVnd: '100.000', usageLimit: '1 000', starts: '2027-01-01', ends: '2027-01-31' }
  expect(await write({}, sent({ do: 'newVoucher', ...code, sandbox: 'another' }))).toEqual({ done: 'newVoucher' })
  expect(await write({}, sent({ do: 'newVoucher', ...code, value: '15 %', maxDiscountVnd: '30,000', usageLimit: '1e3', starts: '2027-01-01T00:00' }))).toEqual({ done: 'newVoucher' })
  expect(vi.mocked(changeCategory).mock.calls).toEqual([
    ['the actor of the session', { do: 'create', name: 'n'.repeat(400) }],
    ['the actor of the session', { do: 'rename', category: 'c'.repeat(130), name: 'Quà Tết' }],
  ])
  const made = { do: 'create', code: 'tet2027', kind: 'percent', value: 15, maxDiscountVnd: null, minSpendVnd: 100_000, usageLimit: 1_000, starts: '2027-01-01', ends: '2027-01-31' }
  expect(vi.mocked(changeVoucher).mock.calls).toEqual([
    ['the actor of the session', made],
    ['the actor of the session', { ...made, value: Number.NaN, maxDiscountVnd: 30_000, usageLimit: Number.NaN }],
  ])
  expect(refresh).toHaveBeenCalledTimes(4)
  vi.mocked(changeVoucher).mockResolvedValue({ refused: 'invalid', fields: ['value'] })
  expect(await write({}, sent({ do: 'newVoucher', ...code }))).toEqual({ refused: 'invalid', fields: ['value'], typed: code })
  vi.mocked(changeVoucher).mockResolvedValue({ refused: 'taken' })
  expect(await write({}, sent({ do: 'newVoucher', ...code }))).toEqual({ refused: 'taken', fields: undefined, typed: code })
  expect(refresh).toHaveBeenCalledTimes(5)
})

test('a typed form that names none of the three, or is no form, reaches no function; a failure is said as unsure with what was typed, never thrown', async () => {
  for (const what of ['suspend', 'cancelOrder', '', 'toString', '__proto__']) expect(await write({}, sent({ do: what, name: 'n' }))).toEqual({ refused: 'missing' })
  expect(await write({}, 'not a form' as never)).toEqual({ refused: 'missing' })
  expect([vi.mocked(changeCategory).mock.calls, vi.mocked(changeVoucher).mock.calls]).toEqual([[], []])
  vi.mocked(changeCategory).mockRejectedValue(new Error('the database rests'))
  expect(await write({}, sent({ do: 'newCategory', name: 'Quà Tết' }))).toEqual({ refused: 'unsure', typed: { name: 'Quà Tết' } })
  expect(refresh).not.toHaveBeenCalled()
})
