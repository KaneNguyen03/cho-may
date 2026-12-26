import { cache } from 'react'
import { z } from 'zod'
import { orderStatuses } from '../../domain/states'
import { getActor, orResting } from '../../server/auth/actor'
import { ordersToAPage, readOrder, readOrders } from '../../server/data/orders'
import { readWallet } from '../../server/data/wallet'

const state = z.enum(orderStatuses).optional().catch(undefined)
const numbered = z.coerce.number().int().min(1).max(1_000).catch(1)

/**
 * A page of the visitor's own orders, read for this request alone. The state and the page number come from the address, typed by anybody:
 * a state that is not one shows every order, a page that is not one shows the first, and a page past the last shows the last.
 */
export function myOrderList(asked: { status?: unknown; page?: unknown }) {
  const [status, page] = [state.parse(asked.status), numbered.parse(asked.page)]
  return orResting(async () => {
    const actor = await getActor()
    const first = await readOrders(actor, { status, page })
    const held = Object.values(first.counts).reduce((sum, each) => sum + each, 0)
    const pages = Math.max(1, Math.ceil((status ? (first.counts[status] ?? 0) : held) / ordersToAPage))
    const shown = page > pages ? await readOrders(actor, { status, page: pages }) : first
    return { ...shown, held, status, page: Math.min(page, pages), pages }
  })
}

/** One order of the visitor's own, by the id in the address, with what their demo wallet holds if the wallet paid for it. An id that is not one reaches no query. */
export function myOrder(asked: unknown) {
  const id = z.uuid().safeParse(asked)
  if (!id.success) return undefined
  return orResting(async () => {
    const actor = await getActor()
    const { order } = await readOrder(actor, { id: id.data })
    return { order, balanceVnd: order?.paymentMethod === 'wallet' ? (await readWallet(actor)).balanceVnd : undefined }
  })
}

/** How many orders the visitor has placed, asked once for each request: an empty cart leads to them. */
export const myOrderCount = cache(async () => {
  const answer = await orResting(async () => readOrders(await getActor()))
  return 'counts' in answer ? Object.values(answer.counts).reduce((sum, each) => sum + each, 0) : 0
})
