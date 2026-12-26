export const roles = ['buyer', 'seller', 'admin'] as const
export const orderStatuses = ['pending', 'confirmed', 'shipping', 'delivered', 'cancelled'] as const
export const productStatuses = ['draft', 'pending', 'active', 'rejected', 'hidden'] as const
export const shopStatuses = ['pending', 'active', 'rejected', 'suspended'] as const
export const paymentMethods = ['cod', 'wallet'] as const

export type Role = (typeof roles)[number]
export type OrderStatus = (typeof orderStatuses)[number]
export type ProductStatus = (typeof productStatuses)[number]
export type ShopStatus = (typeof shopStatuses)[number]
export type PaymentMethod = (typeof paymentMethods)[number]
export type PaymentStatus = 'unpaid' | 'paid' | 'refunded'
export type ProductField = 'title' | 'description' | 'photos' | 'category' | 'price' | 'dealPrice' | 'stock'

type Move<Status> = readonly [from: Status, to: Status, ...by: Role[]]

const orderMoves: Move<OrderStatus>[] = [
  ['pending', 'confirmed', 'seller'],
  ['confirmed', 'shipping', 'seller'],
  ['shipping', 'delivered', 'seller'],
  ['pending', 'cancelled', 'buyer', 'seller', 'admin'],
  ['confirmed', 'cancelled', 'buyer', 'seller', 'admin'],
  ['shipping', 'cancelled', 'admin'],
]

const productMoves: Move<ProductStatus>[] = [
  ['draft', 'pending', 'seller'],
  ['pending', 'active', 'admin'],
  ['pending', 'rejected', 'admin'],
  ['active', 'hidden', 'seller'],
  ['hidden', 'active', 'seller'],
  ['active', 'pending', 'seller'],
  ['hidden', 'pending', 'seller'],
]

const shopMoves: Move<ShopStatus>[] = [
  ['pending', 'active', 'admin'],
  ['pending', 'rejected', 'admin'],
  ['active', 'suspended', 'admin'],
  ['suspended', 'active', 'admin'],
]

const listedIn =
  <Status>(moves: Move<Status>[]) =>
  (from: Status, to: Status, actorRole: Role) =>
    moves.some(([before, after, ...by]) => before === from && after === to && by.includes(actorRole))

/**
 * The only authority on how an order moves. A move that is not in the table is refused, whoever asks.
 * The role is the part the actor plays in this order: its buyer, the seller whose shop it is from, or an admin.
 * Whether the actor is that buyer or that seller is the data layer's to check.
 */
export const canTransition = listedIn(orderMoves)

/** How a product moves: the seller is the one whose shop it is in. */
export const canProductTransition = listedIn(productMoves)

/** How a shop moves: only at an admin's hand. */
export const canShopTransition = listedIn(shopMoves)

const appliedAtOnce: readonly string[] = ['price', 'dealPrice', 'stock'] satisfies ProductField[]

/**
 * Only a change of price or stock applies at once. Any other change, also of a field this rule does not know,
 * sends a product that is on sale or hidden back to pending: hiding a product is no way round the review.
 */
export const statusAfterEdit = (status: ProductStatus, changed: readonly ProductField[]): ProductStatus =>
  (status === 'active' || status === 'hidden') && changed.some((field) => !appliedAtOnce.includes(field)) ? 'pending' : status

/** Wallet: paid at checkout, refunded on cancellation. Cash on delivery: unpaid until delivered. */
export function paymentStatus(method: PaymentMethod, status: OrderStatus): PaymentStatus {
  if (method === 'wallet') return status === 'cancelled' ? 'refunded' : 'paid'
  if (method !== 'cod') throw new RangeError(`not a payment method: ${String(method)}`)
  return status === 'delivered' ? 'paid' : 'unpaid'
}
