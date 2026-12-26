import { expect, test } from 'vitest'
import { freeShippingFromVnd, priceCheckout, shippingFeeVnd, type Line } from './pricing'
import type { Voucher } from './voucher'

const seed = Number(process.env.PRICING_SEED ?? 20_261_226)
if (!Number.isSafeInteger(seed)) throw new Error(`PRICING_SEED has to be a whole number, and is "${process.env.PRICING_SEED}"`)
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
  const unused = [...'abcdef']
  const shops: { shopId: string; lines: Line[] }[] = []
  for (let count = pick(6); shops.length < count; ) {
    const sameAsTheLast = shops.length > 0 && pick(3) === 0
    const lines = sameAsTheLast ? shops[shops.length - 1].lines : Array.from({ length: 1 + pick(4) }, line)
    shops.push({ shopId: unused.splice(pick(unused.length), 1)[0], lines })
  }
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

function discountWorkedOutApart(voucher: Voucher, items: bigint) {
  if (items < BigInt(voucher.minSpendVnd)) return 0n
  const asked = voucher.kind === 'percent' ? (items * BigInt(voucher.value)) / 100n : BigInt(voucher.value)
  const capped = voucher.maxDiscountVnd !== null && asked > BigInt(voucher.maxDiscountVnd) ? BigInt(voucher.maxDiscountVnd) : asked
  return capped > items ? items : capped
}

test(`${carts} random carts from seed ${seed}: the shares sum exactly, the đồng left over go to the largest remainders, and the order of the shops changes nothing`, () => {
  const pick = integersFrom(seed)
  let shared = 0
  let tiesSettledById = 0
  for (let index = 0; index < carts; index += 1) {
    const { shops, code } = randomCart(pick)
    const replay = `cart ${index} of seed ${seed}; replay with PRICING_SEED=${seed} npx --no-install vitest run src/domain/pricing.random.test.ts`
    const { orders } = priceCheckout(shops, code)
    const subtotals = shops.map((shop) => shop.lines.reduce((sum, line) => sum + BigInt(line.dealPriceVnd ?? line.priceVnd) * BigInt(line.quantity), 0n))
    const items = subtotals.reduce((sum, subtotalVnd) => sum + subtotalVnd, 0n)
    const discount = code ? discountWorkedOutApart(code.voucher, items) : 0n
    if (discount > 0n && shops.length > 1) shared += 1

    expect(orders.map((order) => BigInt(order.subtotalVnd)), replay).toEqual(subtotals)
    expect(orders.reduce((sum, order) => sum + BigInt(order.discountVnd), 0n), replay).toBe(discount)
    expect(priceCheckout(shops.toReversed(), code).orders, replay).toEqual(orders.toReversed())
    const split = orders.map((order, shop) => {
      expect(Object.values(order).every((vnd) => Number.isInteger(vnd) && vnd >= 0), replay).toBe(true)
      expect(order.discountVnd, replay).toBeLessThanOrEqual(order.subtotalVnd)
      expect(order.shippingVnd, replay).toBe(order.subtotalVnd >= freeShippingFromVnd ? 0 : shippingFeeVnd)
      expect(order.totalVnd, replay).toBe(order.subtotalVnd - order.discountVnd + order.shippingVnd)
      const exact = discount * subtotals[shop]
      const extra = items === 0n ? 0n : BigInt(order.discountVnd) - exact / items
      expect(extra === 0n || extra === 1n, replay).toBe(true)
      return { shopId: shops[shop].shopId, remainder: items === 0n ? 0n : exact % items, served: extra === 1n }
    })
    for (const served of split.filter((share) => share.served))
      for (const passed of split.filter((share) => !share.served)) {
        const tie = served.remainder === passed.remainder
        if (tie) tiesSettledById += 1
        expect(served.remainder > passed.remainder || (tie && served.shopId < passed.shopId), replay).toBe(true)
      }
  }
  expect(shared).toBeGreaterThan(carts / 4)
  expect(tiesSettledById).toBeGreaterThan(carts / 100)
})

test('the same seed makes the same carts, and another seed makes others', () => {
  const drawn = (start: number) => {
    const pick = integersFrom(start)
    return JSON.stringify(Array.from({ length: 20 }, () => randomCart(pick)))
  }
  expect(drawn(seed)).toBe(drawn(seed))
  expect(drawn(seed)).not.toBe(drawn(seed + 1))
})
