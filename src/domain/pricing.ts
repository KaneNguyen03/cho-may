import { dong, portion } from './money'
import { discountOf, refusalOf, type Voucher, type VoucherRefusal } from './voucher'

export const shippingFeeVnd = 15_000
export const freeShippingFromVnd = 99_000

export type Line = { priceVnd: number; dealPriceVnd?: number | null; quantity: number }
export type Shop = { shopId: string; lines: readonly Line[] }
export type OrderPrice = { subtotalVnd: number; discountVnd: number; shippingVnd: number; totalVnd: number }
export type Code = { voucher: Voucher; at: Date; usedByBuyer: boolean }

const sum = (amounts: readonly number[]) => dong(amounts.reduce((total, amount) => total + dong(amount), 0))

/** What one unit costs: the deal price when there is one. A price under 1 ₫, or a deal price that is not under the price, is refused. */
export function unitPrice({ priceVnd, dealPriceVnd }: Line) {
  const charged = dong(dealPriceVnd ?? priceVnd)
  const underThePrice = dealPriceVnd == null || charged < dong(priceVnd)
  if (charged < 1 || !underThePrice) throw new RangeError(`not a price: ${priceVnd} with a deal price of ${dealPriceVnd}`)
  return charged
}

export function lineTotal(line: Line) {
  if (!Number.isInteger(line.quantity) || line.quantity < 1) throw new RangeError(`not a quantity: ${line.quantity}`)
  return dong(unitPrice(line) * line.quantity)
}

export const subtotal = (lines: readonly Line[]) => sum(lines.map(lineTotal))

export const shippingFor = (subtotalVnd: number) => (dong(subtotalVnd) >= freeShippingFromVnd ? 0 : shippingFeeVnd)

/**
 * Splits a checkout's discount across its shop orders in proportion to their subtotals, by largest remainder:
 * each share is rounded down, and the đồng left over go one each to the largest remainders.
 * Between equal remainders the shop whose id sorts first, as plain text, is served first,
 * so a shop's share never depends on the order the shops are listed in.
 * The shares come back in the order given: whole đồng, never negative, never more than their order's subtotal, summing exactly to the discount.
 */
export function allocate(discountVnd: number, orders: readonly { shopId: string; subtotalVnd: number }[]) {
  const itemsVnd = sum(orders.map((order) => order.subtotalVnd))
  if (dong(discountVnd) > itemsVnd) throw new RangeError('a discount is never more than what it is taken from')
  if (new Set(orders.map((order) => order.shopId)).size < orders.length) throw new RangeError('a checkout has one order for each shop')
  if (itemsVnd === 0) return orders.map(() => 0)
  const roundedDown = orders.map((order) => portion(discountVnd, order.subtotalVnd, itemsVnd))
  const shares = roundedDown.map((share) => share.whole)
  const leftOver = discountVnd - sum(shares)
  const servedFirst = orders
    .map((_, index) => index)
    .sort((a, b) => roundedDown[b].remainder - roundedDown[a].remainder || (orders[a].shopId < orders[b].shopId ? -1 : 1))
  for (const index of servedFirst.slice(0, leftOver)) shares[index] += 1
  return shares
}

/**
 * Prices a checkout: one order for each shop, in the order given. Shipping is free from a shop's own subtotal of 99.000 ₫, read before any discount.
 * A code that is refused takes nothing off, and the reason comes back with the prices.
 */
export function priceCheckout(shops: readonly Shop[], code?: Code): { orders: OrderPrice[]; refused: VoucherRefusal | null } {
  if (shops.some((shop) => shop.lines.length === 0)) throw new RangeError('an order has at least one line')
  const subtotals = shops.map((shop) => ({ shopId: shop.shopId, subtotalVnd: subtotal(shop.lines) }))
  const itemsVnd = sum(subtotals.map((order) => order.subtotalVnd))
  const refused = code ? refusalOf(code.voucher, { subtotalVnd: itemsVnd, at: code.at, usedByBuyer: code.usedByBuyer }) : null
  const discountVnd = code && !refused ? discountOf(code.voucher, itemsVnd) : 0
  const discounts = allocate(discountVnd, subtotals)
  const orders = subtotals.map(({ subtotalVnd }, index) => {
    const shippingVnd = shippingFor(subtotalVnd)
    return { subtotalVnd, discountVnd: discounts[index], shippingVnd, totalVnd: subtotalVnd - discounts[index] + shippingVnd }
  })
  return { orders, refused }
}
