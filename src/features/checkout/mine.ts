import { randomUUID } from 'node:crypto'
import { z } from 'zod'
import { getActor, orResting } from '../../server/auth/actor'
import { readAddress } from '../../server/data/address'
import { placeOrder, readCheckout, seenAs, type CheckoutAnswer } from '../../server/data/checkout'
import { readOrders } from '../../server/data/orders'
import type { Actor } from '../../server/data/users'
import { readVouchers } from '../../server/data/vouchers'
import { readWallet } from '../../server/data/wallet'

export { seenAs }
export type Bill = Awaited<ReturnType<typeof readCheckout>>
export type Priced = Extract<Bill, { totalVnd: number }>
export type Asked = { key: string; payment: string; seen: string; code: string; address: Record<'recipient' | 'phone' | 'line' | 'province', string> }
export type Ordered = CheckoutAnswer

export const priced = (bill: Bill): bill is Priced => 'totalVnd' in bill

/**
 * Orders the actor's cart only as the page showed it: placeOrder is handed the mark of that page and compares it under its own locks, so no change can slip in between.
 * The browser sends no amount: the mark is compared, and every price is worked out again by placeOrder.
 */
export const orderAsShown = (actor: Actor | undefined, { key, payment, seen, code, address }: Asked): Promise<Ordered> =>
  placeOrder(actor, { key, payment, address, seen, code: code || undefined })

/**
 * What the checkout page shows a visitor, read for this request alone: their cart as src/domain prices it from their own sandbox's rows, with the code in the address taken off or refused,
 * and, when it can be ordered, their saved address, their demo wallet, the codes they could use, the mark of this bill and a new key for the press of this form.
 * A visitor whose cart is empty is told how many orders they have, so an order whose answer was lost is found.
 */
export function myCheckout(code?: unknown) {
  return orResting(async () => {
    const actor = await getActor()
    const bill = await readCheckout(actor, { code })
    const placed = 'blocked' in bill && bill.blocked === 'empty' ? Object.values((await readOrders(actor)).counts).reduce((sum, held) => sum + held, 0) : 0
    if (!priced(bill)) return { bill, ready: undefined, placed }
    const [{ address }, { balanceVnd = 0 }, { vouchers }] = await Promise.all([readAddress(actor), readWallet(actor), readVouchers(actor)])
    return { bill, ready: { bill, address, balanceVnd, vouchers, seen: seenAs(bill), press: randomUUID() } }
  })
}

/** The orders of one checkout of the visitor's own, by the id in the address. An id that is not one, or a checkout that is not theirs, has none. */
export function myOrders(asked: unknown) {
  const id = z.uuid().safeParse(asked)
  if (!id.success) return undefined
  return orResting(async () => {
    const actor = await getActor()
    const { orders } = await readOrders(actor, { checkout: id.data })
    const fromTheWallet = orders[0]?.paymentMethod === 'wallet'
    return { orders, balanceVnd: fromTheWallet ? (await readWallet(actor)).balanceVnd : undefined }
  })
}
