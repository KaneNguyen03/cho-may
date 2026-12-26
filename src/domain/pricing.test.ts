import { expect, test } from 'vitest'
import golden from '../../evals/golden/pricing.json'
import { mostVnd } from './money'
import { allocate, freeShippingFromVnd, lineTotal, priceCheckout, shippingFeeVnd, shippingFor, subtotal, unitPrice, type Code, type Line, type OrderPrice } from './pricing'
import type { Voucher } from './voucher'

type GoldenCart = { name: string; why: string; voucher?: string; usedByBuyer?: boolean; refused?: string; shops: Line[][]; orders: OrderPrice[] }
type GoldenVoucher = Omit<Voucher, 'kind' | 'startsAt' | 'endsAt'> & { kind: string; startsAt: string; endsAt: string }

const carts: GoldenCart[] = golden.carts
const vouchers: Record<string, GoldenVoucher> = golden.vouchers

function codeOf(cart: GoldenCart): Code | undefined {
  if (!cart.voucher) return undefined
  const written = vouchers[cart.voucher]
  const voucher = { ...written, kind: written.kind as Voucher['kind'], startsAt: new Date(written.startsAt), endsAt: new Date(written.endsAt) }
  return { voucher, at: new Date(golden.at), usedByBuyer: cart.usedByBuyer ?? false }
}

const priced = (cart: GoldenCart) => priceCheckout(cart.shops, codeOf(cart))

test.each(carts)('golden cart: $name', (cart) => {
  expect(priced(cart)).toEqual({ orders: cart.orders, refused: cart.refused ?? null })
})

test('the golden set holds at least 40 carts, each with its reason, and every edge the plan names', () => {
  const subtotals = carts.flatMap((cart) => cart.orders.map((order) => order.subtotalVnd))
  const lines = carts.flatMap((cart) => cart.shops.flat())
  const shared = carts.filter((cart) => cart.voucher && !cart.refused && cart.shops.length > 1)
  expect(carts.length).toBeGreaterThanOrEqual(40)
  expect(new Set(carts.map((cart) => cart.name)).size).toBe(carts.length)
  expect(carts.every((cart) => cart.why.length > 20)).toBe(true)
  expect(subtotals).toEqual(expect.arrayContaining([98_999, 99_000, 99_001]))
  expect(lines.some((line) => line.quantity === 10)).toBe(true)
  expect(lines.some((line) => line.dealPriceVnd)).toBe(true)
  expect(carts.some((cart) => cart.shops.length === 0)).toBe(true)
  expect(shared.length).toBeGreaterThanOrEqual(8)
  expect(carts.map((cart) => cart.refused)).toEqual(expect.arrayContaining(['inactive', 'not-started', 'ended', 'used-up', 'already-used', 'below-minimum']))
})

test('the report: every golden cart with its totals', () => {
  const dots = (vnd: number) => String(vnd).replace(/\B(?=(\d{3})+$)/g, '.')
  const rows = carts.map((cart) => {
    const { orders, refused } = priced(cart)
    const sums = orders.map((order) => `${dots(order.subtotalVnd)} − ${dots(order.discountVnd)} + ${dots(order.shippingVnd)} = ${dots(order.totalVnd)}`)
    return `${cart.name}${cart.voucher ? ` [${cart.voucher}${refused ? `, refused: ${refused}` : ''}]` : ''}: ${sums.join(' | ') || 'no order'}`
  })
  console.log(['golden carts, one sum for each shop: subtotal − discount + shipping = total', ...rows].join('\n'))
  expect(rows).toHaveLength(carts.length)
})

test('shipping is 15.000 ₫ under a shop subtotal of 99.000 ₫ and free from it', () => {
  expect([shippingFeeVnd, freeShippingFromVnd]).toEqual([15_000, 99_000])
  expect([0, 1, 98_999].map(shippingFor)).toEqual([15_000, 15_000, 15_000])
  expect([99_000, 99_001, mostVnd].map(shippingFor)).toEqual([0, 0, 0])
})

test('a line is its unit price, the deal price when there is one, times its quantity', () => {
  expect(unitPrice({ priceVnd: 120_000, dealPriceVnd: 89_000, quantity: 3 })).toBe(89_000)
  expect(unitPrice({ priceVnd: 120_000, dealPriceVnd: null, quantity: 3 })).toBe(120_000)
  expect(lineTotal({ priceVnd: 120_000, dealPriceVnd: 89_000, quantity: 3 })).toBe(267_000)
  expect(subtotal([])).toBe(0)
  expect(subtotal([{ priceVnd: 1, quantity: 1 }, { priceVnd: 2, quantity: 10 }])).toBe(21)
})

test.each([0, -1, 1.5, Number.NaN, Number.POSITIVE_INFINITY, '2' as never])('a quantity of %j is refused', (quantity) => {
  expect(() => lineTotal({ priceVnd: 10_000, quantity })).toThrow(RangeError)
})

test('a price that is not whole đồng, or a sum too large for the column, is refused, never rounded', () => {
  expect(() => lineTotal({ priceVnd: 10_000.5, quantity: 1 })).toThrow(RangeError)
  expect(() => lineTotal({ priceVnd: 10_000, dealPriceVnd: -1, quantity: 1 })).toThrow(RangeError)
  expect(() => lineTotal({ priceVnd: mostVnd, quantity: 2 })).toThrow(RangeError)
  expect(() => subtotal([{ priceVnd: mostVnd, quantity: 1 }, { priceVnd: 1, quantity: 1 }])).toThrow(RangeError)
  expect(() => shippingFor(98_999.5)).toThrow(RangeError)
  expect(priceCheckout([[{ priceVnd: mostVnd, quantity: 1 }]]).orders[0].totalVnd).toBe(mostVnd)
  expect(() => priceCheckout([[{ priceVnd: mostVnd, quantity: 1 }], [{ priceVnd: 1, quantity: 1 }]])).toThrow(RangeError)
})

test('a shop with no line is not an order', () => {
  expect(() => priceCheckout([[]])).toThrow('an order has at least one line')
  expect(() => priceCheckout([[{ priceVnd: 10_000, quantity: 1 }], []])).toThrow(RangeError)
})

test('the shares of a discount are exact at the edges', () => {
  expect(allocate(0, [])).toEqual([])
  expect(allocate(0, [0, 0])).toEqual([0, 0])
  expect(allocate(0, [50_000, 70_000])).toEqual([0, 0])
  expect(allocate(1, [1, 1])).toEqual([1, 0])
  expect(allocate(2, [1, 1, 1])).toEqual([1, 1, 0])
  expect(allocate(1, [1, 2])).toEqual([0, 1])
  expect(allocate(120_000, [50_000, 70_000])).toEqual([50_000, 70_000])
  expect(allocate(10, [0, 30])).toEqual([0, 10])
  expect(allocate(mostVnd - 1, [1_073_741_823, 1_073_741_824])).toEqual([1_073_741_823, 1_073_741_823])
})

test('a discount larger than what it is taken from is refused, and so is one that is not money', () => {
  expect(() => allocate(5, [2, 2])).toThrow('a discount is never more than what it is taken from')
  expect(() => allocate(1, [])).toThrow(RangeError)
  expect(() => allocate(-1, [10])).toThrow(RangeError)
  expect(() => allocate(0.5, [10])).toThrow(RangeError)
  expect(() => allocate(1, [10, 0.5])).toThrow(RangeError)
})
