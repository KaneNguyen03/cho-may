import { refresh } from 'next/cache'
import { beforeEach, expect, test, vi } from 'vitest'
import { order } from './actions'
import { orderAsShown } from './mine'

vi.mock('next/cache', () => ({ refresh: vi.fn() }))
vi.mock('next/navigation', () => ({
  redirect: (to: string) => {
    throw new Error(`redirect to ${to}`)
  },
}))
vi.mock('../../server/auth/actor', () => ({
  getActor: async () => 'the actor of the session',
  orResting: async (work: () => Promise<unknown>) => work().catch(() => ({ refused: 'resting' })),
}))
vi.mock('./mine', () => ({ orderAsShown: vi.fn() }))

const answers = (answer: object) => vi.mocked(orderAsShown).mockResolvedValue(answer)
const typed = { locale: 'vi', key: 'the-key', seen: 'the-mark', code: 'MAY10', payment: 'wallet', recipient: 'Tôi', phone: '0912 345 678', line: '1 ngõ Chợ Mây', province: 'Huế' }

function form(fields: Record<string, string | Blob> = {}) {
  const sent = new FormData()
  for (const [name, value] of Object.entries({ ...typed, ...fields })) sent.set(name, value)
  return sent
}

beforeEach(() => void vi.clearAllMocks())

test('a press hands on the actor of the session, the key, the mark, the code, the payment method and the address, and nothing else the form carries', async () => {
  answers({ refused: 'wallet' })
  const state = await order({}, form({ total: '1', totalVnd: '1', price: '1', sandbox: 'another', buyer: 'another' }))
  const { locale, key, seen, code, payment, ...address } = typed
  expect(orderAsShown).toHaveBeenCalledExactlyOnceWith('the actor of the session', { key, seen, code, payment, address })
  expect([locale, state]).toEqual(['vi', { refused: 'wallet', fields: [], typed: { ...address, payment } }])
  expect(refresh).toHaveBeenCalledOnce()
})

test('every field is cut to one character past its bound before anything reads it, and a field that is not text is empty', async () => {
  answers({ refused: 'invalid', fields: ['address.recipient'] })
  const long = 'x'.repeat(5000)
  await order({}, form({ key: long, seen: long, code: long, payment: long, recipient: long, phone: long, line: long, province: new Blob(['x']) }))
  const [, asked] = vi.mocked(orderAsShown).mock.calls[0]
  expect([asked.key, asked.seen, asked.code, asked.payment, asked.address.recipient, asked.address.phone, asked.address.line].map((value) => value.length)).toEqual([40, 64, 21, 10, 61, 21, 201])
  expect(asked.address.province).toBe('')
})

test.each([undefined, null, 'recipient=x', 1, {}, [], { get: 'not a function' }])('a press that is not a form, %j, is refused in words before anything reads it, and asks nothing', async (sent) => {
  expect(await order({}, sent as never)).toEqual({ refused: 'unavailable' })
  expect([vi.mocked(orderAsShown).mock.calls.length, vi.mocked(refresh).mock.calls.length]).toEqual([0, 0])
})

test.each([
  ['vi', '/vi/checkout/done?id=the-checkout'],
  ['en', '/en/checkout/done?id=the-checkout'],
  ['//evil.example', '/vi/checkout/done?id=the-checkout'],
  ['', '/vi/checkout/done?id=the-checkout'],
])('an order that went through leads to its confirmation in the language of the form, %j, and never to an address the form names', async (locale, to) => {
  answers({ checkout: { id: 'the-checkout' } })
  await expect(order({}, form({ locale }))).rejects.toThrow(`redirect to ${to}`)
})

test('wrong address fields come back by their names with what was typed, and the page is not asked again', async () => {
  answers({ refused: 'invalid', fields: ['address.phone', 'address.province', 'key'] })
  expect(await order({}, form({ phone: '123' }))).toMatchObject({ refused: 'invalid', fields: ['phone', 'province'], typed: { phone: '123', payment: 'wallet' } })
  expect(refresh).not.toHaveBeenCalled()
})

test('a request wrong in a field the visitor cannot see is told only that it did not work', async () => {
  answers({ refused: 'invalid', fields: ['key', 'payment'] })
  expect(await order({}, form())).toMatchObject({ refused: 'unavailable', fields: [] })
})

test('a press whose outcome is not known says so and leaves the page, its key and its mark as they are, so the same press can be sent again', async () => {
  vi.mocked(orderAsShown).mockRejectedValue(new Error('connection lost'))
  expect(await order({}, form())).toMatchObject({ refused: 'unsure' })
  expect(refresh).not.toHaveBeenCalled()
})

test.each(['changed', 'soldOut', 'gone', 'empty', 'limit', 'nobody', 'placed', 'spent', 'voucher'])('after a press refused as %s the page is asked again, so it shows the cart as it is now', async (refused) => {
  answers({ refused })
  expect(await order({}, form())).toMatchObject({ refused })
  expect(refresh).toHaveBeenCalledOnce()
})
