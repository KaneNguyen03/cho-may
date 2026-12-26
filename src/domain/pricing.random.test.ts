import { expect, test } from 'vitest'
import { freeShippingFromVnd, priceCheckout, shippingFeeVnd, type Line } from './pricing'
import type { Voucher } from './voucher'

const seed = Number(process.env.PRICING_SEED ?? 20_261_226)
const carts = 10_000
const at = new Date('2026-12-26T05:00:00Z')

function integersFrom(start: number) {
  let state = start >>> 0
  return (below: number) => {
    state = (state + 0x6d2b79f5) >>> 0
    let mixed = Math.imul(state ^ (state >>> 15), state | 1)
    mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61)
    return ((mixed ^ (mixed >>> 14)) >>> 0) % below
  }
}

function randomCart(pick: (below: number) => number) {
  const line = (): Line => {
    const priceVnd = 2 + pick([200, 60_000, 400_000, 5_000_000][pick(4)])
    return { priceVnd, dealPriceVnd: pick(3) === 0 ? 1 + pick(priceVnd - 1) : null, quantity: 1 + pick(10) }
  }
  const shops = Array.from({ length: pick(6) }, () => Array.from({ length: 1 + pick(4) }, line))
  const percent = pick(2) === 0
  const voucher: Voucher = {
    kind: percent ? 'percent' : 'fixed',
    value: percent ? 1 + pick(100) : 1 + pick(600_000),
    maxDiscountVnd: percent && pick(2) === 0 ? pick(120_000) : null,
    minSpendVnd: pick(3) === 0 ? pick(500_000) : 0,
    startsAt: new Date('2026-12-01T00:00:00Z'),
    endsAt: new Date('2027-01-01T00:00:00Z'),
    usageLimit: 10,
    usedCount: 0,
    active: true,
  }
  return { shops, code: pick(5) === 0 ? undefined : { voucher, at, usedByBuyer: false } }
}

function discountWorkedOutApart(voucher: Voucher, whole: bigint) {
  if (whole < BigInt(voucher.minSpendVnd)) return 0n
  const asked = voucher.kind === 'percent' ? (whole * BigInt(voucher.value)) / 100n : BigInt(voucher.value)
  const capped = voucher.maxDiscountVnd !== null && asked > BigInt(voucher.maxDiscountVnd) ? BigInt(voucher.maxDiscountVnd) : asked
  return capped > whole ? whole : capped
}

test(`${carts} random carts from seed ${seed}: the shares of a discount sum exactly, are never negative and stay in proportion`, () => {
  const pick = integersFrom(seed)
  let shared = 0
  for (let index = 0; index < carts; index += 1) {
    const { shops, code } = randomCart(pick)
    const replay = `cart ${index} of seed ${seed}; replay with PRICING_SEED=${seed} npx --no-install vitest run src/domain/pricing.random.test.ts`
    const { orders } = priceCheckout(shops, code)
    const subtotals = shops.map((lines) => lines.reduce((sum, line) => sum + BigInt(line.dealPriceVnd ?? line.priceVnd) * BigInt(line.quantity), 0n))
    const whole = subtotals.reduce((sum, subtotalVnd) => sum + subtotalVnd, 0n)
    const discount = code ? discountWorkedOutApart(code.voucher, whole) : 0n
    if (discount > 0n && shops.length > 1) shared += 1

    expect(orders.map((order) => BigInt(order.subtotalVnd)), replay).toEqual(subtotals)
    expect(orders.reduce((sum, order) => sum + BigInt(order.discountVnd), 0n), replay).toBe(discount)
    orders.forEach((order, shop) => {
      expect(Object.values(order).every((vnd) => Number.isInteger(vnd) && vnd >= 0), replay).toBe(true)
      expect(order.discountVnd, replay).toBeLessThanOrEqual(order.subtotalVnd)
      expect(order.shippingVnd, replay).toBe(order.subtotalVnd >= freeShippingFromVnd ? 0 : shippingFeeVnd)
      expect(order.totalVnd, replay).toBe(order.subtotalVnd - order.discountVnd + order.shippingVnd)
      const offProportion = BigInt(order.discountVnd) * whole - discount * subtotals[shop]
      expect(offProportion > -whole && offProportion < whole, replay).toBe(true)
    })
  }
  expect(shared).toBeGreaterThan(carts / 4)
})

test('the same seed makes the same carts, and another seed makes others', () => {
  const drawn = (start: number) => {
    const pick = integersFrom(start)
    return JSON.stringify(Array.from({ length: 20 }, () => randomCart(pick)))
  }
  expect(drawn(seed)).toBe(drawn(seed))
  expect(drawn(seed)).not.toBe(drawn(seed + 1))
})
