import { dong, portion } from './money'
import { discountOf, refusalOf, type Voucher, type VoucherRefusal } from './voucher'

export const shippingFeeVnd = 15_000
export const freeShippingFromVnd = 99_000

export type Line = { priceVnd: number; dealPriceVnd?: number | null; quantity: number }
export type OrderPrice = { subtotalVnd: number; discountVnd: number; shippingVnd: number; totalVnd: number }
export type Code = { voucher: Voucher; at: Date; usedByBuyer: boolean }

const sum = (amounts: readonly number[]) => dong(amounts.reduce((total, amount) => total + dong(amount), 0))

export const unitPrice = (line: Line) => dong(line.dealPriceVnd ?? line.priceVnd)

export function lineTotal(line: Line) {
  if (!Number.isInteger(line.quantity) || line.quantity < 1) throw new RangeError(`not a quantity: ${line.quantity}`)
  return dong(unitPrice(line) * line.quantity)
}

export const subtotal = (lines: readonly Line[]) => sum(lines.map(lineTotal))

export const shippingFor = (subtotalVnd: number) => (dong(subtotalVnd) >= freeShippingFromVnd ? 0 : shippingFeeVnd)

/**
 * Splits a checkout's discount across its shop orders in proportion to their subtotals, by largest remainder:
 * each share is rounded down, and the đồng left over go one each to the largest remainders, equal remainders in cart order.
 * The shares are whole đồng, never negative, never more than their order's subtotal, and sum exactly to the discount.
 */
export function allocate(discountVnd: number, subtotals: readonly number[]) {
  const whole = sum(subtotals)
  if (dong(discountVnd) > whole) throw new RangeError('a discount is never more than what it is taken from')
  if (whole === 0) return subtotals.map(() => 0)
  const exact = subtotals.map((part) => portion(discountVnd, part, whole))
  const shares = exact.map((share) => share.whole)
  const leftOver = discountVnd - sum(shares)
  const byRemainder = exact.map((_, index) => index).sort((a, b) => exact[b].remainder - exact[a].remainder)
  for (const index of byRemainder.slice(0, leftOver)) shares[index] += 1
  return shares
}

/**
 * Prices a checkout: one order for each shop, in cart order. Shipping is free from a shop's own subtotal of 99.000 ₫, read before any discount.
 * A code that is refused takes nothing off, and the reason comes back with the prices.
 */
export function priceCheckout(shops: readonly (readonly Line[])[], code?: Code): { orders: OrderPrice[]; refused: VoucherRefusal | null } {
  if (shops.some((lines) => lines.length === 0)) throw new RangeError('an order has at least one line')
  const subtotals = shops.map((lines) => subtotal(lines))
  const refused = code ? refusalOf(code.voucher, { subtotalVnd: sum(subtotals), at: code.at, usedByBuyer: code.usedByBuyer }) : null
  const discounts = allocate(code && !refused ? discountOf(code.voucher, sum(subtotals)) : 0, subtotals)
  const orders = subtotals.map((subtotalVnd, index) => {
    const shippingVnd = shippingFor(subtotalVnd)
    return { subtotalVnd, discountVnd: discounts[index], shippingVnd, totalVnd: subtotalVnd - discounts[index] + shippingVnd }
  })
  return { orders, refused }
}
