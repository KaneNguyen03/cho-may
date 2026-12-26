import { createHash, randomUUID } from 'node:crypto'
import { z } from 'zod'
import { getActor, orResting } from '../../server/auth/actor'
import { readAddress } from '../../server/data/address'
import { placeOrder, readCheckout, type CheckoutAnswer, type CheckoutRefusal } from '../../server/data/checkout'
import { readOrders } from '../../server/data/orders'
import type { Actor } from '../../server/data/users'
import { readWallet } from '../../server/data/wallet'

export type Bill = Awaited<ReturnType<typeof readCheckout>>
export type Priced = Extract<Bill, { totalVnd: number }>
export type Asked = { key: string; payment: string; seen: string; address: Record<'recipient' | 'phone' | 'line' | 'province', string> }
export type Ordered = Omit<CheckoutAnswer, 'refused'> & { refused?: CheckoutRefusal | 'changed' }

export const priced = (bill: Bill): bill is Priced => 'totalVnd' in bill

/** The mark of what a checkout page showed: every line, price, fee and sum of it. A form hands it back, and it is only ever compared. */
export const seenAs = (bill: Priced) => createHash('sha256').update(JSON.stringify(bill)).digest('base64url')

/**
 * Orders the actor's cart only as the page showed it. A cart that can be ordered now and no longer prices as it was shown is refused as changed, and nothing is ordered.
 * A cart that cannot be ordered now still goes to placeOrder: it writes nothing for such a cart, and it answers a key that was used before with the order that key made.
 * The browser sends no amount: the mark is compared, and every price is worked out again by placeOrder.
 */
export async function orderAsShown(actor: Actor | undefined, { key, payment, seen, address }: Asked): Promise<Ordered> {
  const now = await readCheckout(actor)
  if (priced(now) && seenAs(now) !== seen) return { refused: 'changed' }
  return placeOrder(actor, { key, payment, address })
}

/**
 * What the checkout page shows a visitor, read for this request alone: their cart as src/domain prices it from their own sandbox's rows,
 * and, when it can be ordered, their saved address, their demo wallet, the mark of this bill and a new key for the press of this form.
 */
export function myCheckout() {
  return orResting(async () => {
    const actor = await getActor()
    const bill = await readCheckout(actor)
    if (!priced(bill)) return { bill, ready: undefined }
    const [{ address }, { balanceVnd = 0 }] = await Promise.all([readAddress(actor), readWallet(actor)])
    return { bill, ready: { bill, address, balanceVnd, seen: seenAs(bill), press: randomUUID() } }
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
