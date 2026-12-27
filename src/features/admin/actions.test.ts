import { refresh } from 'next/cache'
import { beforeEach, expect, test, vi } from 'vitest'
import { reactivateUser, suspendUser, type UserAnswer } from '../../server/data/users'
import { changeUser } from './actions'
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
  expect(await changeUser({}, sent({ do: 'suspend', user: 'the-user', reason: 'why', actor: 'another', sandbox: 'another' }))).toEqual({ done: 'suspended' })
  expect(await changeUser({}, sent({ do: 'suspend', user: 'x'.repeat(5_000), reason: 'y'.repeat(9_000) }))).toEqual({ done: 'suspended' })
  expect(await changeUser({}, sent({ do: 'reactivate', user: new Blob(['x']), reason: 'not asked for' }))).toEqual({ done: 'active' })
  expect(vi.mocked(suspendUser).mock.calls).toEqual([
    ['the actor of the session', { user: 'the-user', reason: 'why' }],
    ['the actor of the session', { user: 'x'.repeat(40), reason: 'y'.repeat(1_600) }],
  ])
  expect(vi.mocked(reactivateUser).mock.calls).toEqual([['the actor of the session', { user: '' }]])
  expect(refresh).toHaveBeenCalledTimes(3)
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
  expect(await changeUser({}, sent({ do: 'suspend', user: 'u', reason: 'why' }))).toEqual({ refused: said, typed: { reason: 'why' } })
  expect(refresh).toHaveBeenCalledTimes(read)
})

test('a press that names no change, or is no form, reaches no function; a failure is said as unsure, never thrown', async () => {
  for (const what of ['delete', '', 'suspend ']) expect(await changeUser({}, sent({ do: what, user: 'u', reason: 'why' }))).toEqual({ refused: 'missing' })
  expect(await changeUser({}, 'not a form' as never)).toEqual({ refused: 'missing' })
  expect([vi.mocked(suspendUser).mock.calls, vi.mocked(reactivateUser).mock.calls]).toEqual([[], []])
  vi.mocked(suspendUser).mockRejectedValue(new Error('the database rests'))
  expect(await changeUser({}, sent({ do: 'suspend', user: 'u', reason: 'why' }))).toEqual({ refused: 'unsure', typed: { reason: 'why' } })
  expect(refresh).not.toHaveBeenCalled()
})
