import { cache } from 'react'
import { z } from 'zod'
import { tidyQuery } from '../../domain/text'
import { getActor, orResting } from '../../server/auth/actor'
import { orderStatuses, shopStatuses } from '../../domain/states'
import { auditToAPage, readAudit } from '../../server/data/audit'
import { readCategories } from '../../server/data/categories'
import { readAllOrders } from '../../server/data/orders'
import { readForReview, readQueue } from '../../server/data/products'
import { readRatings } from '../../server/data/reviews'
import { countWaiting, readShops } from '../../server/data/shops'
import { readUsers } from '../../server/data/users'
import { readAllVouchers } from '../../server/data/vouchers'

const numbered = z.coerce.number().int().min(1).max(1_000).catch(1)
const state = z.enum(['active', 'suspended']).optional().catch(undefined)
const words = z.string().transform(tidyQuery).catch('')
const shown = z.enum(['pending', 'active', 'rejected', 'hidden', 'ratings']).catch('pending')
const named = z.string().max(120).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/).optional().catch(undefined)
const shopState = z.enum(shopStatuses).optional().catch(undefined)
const orderState = z.enum(orderStatuses).optional().catch(undefined)

/**
 * Whether the visitor is, by their session alone, an admin of their own sandbox. Asked once for each request and kept nowhere between requests.
 * Nobody, a buyer, a seller, a suspended admin and a visitor whose sandbox cannot be asked right now are all "no", so the admin area is an address that leads nowhere for them.
 */
export const administers = cache(async () => {
  const actor = await orResting(getActor)
  return actor !== undefined && 'role' in actor && actor.role === 'admin'
})

/**
 * A page of the accounts of the visitor's own sandbox. The words, the state and the page number come from the address, typed by anybody:
 * the words are cut to the longest a search takes, a state that is not one shows every account, a page that is not one shows the first.
 */
export function myUsers(asked: { q?: unknown; status?: unknown; page?: unknown } = {}) {
  const [q, status, page] = [words.parse(asked.q), state.parse(asked.status), numbered.parse(asked.page)]
  return orResting(async () => ({ ...(await readUsers(await getActor(), { q, status, page })), q, status }))
}

/**
 * A page of what waits for the admin of the visitor's own sandbox: its products in one state, or its ratings. What is shown and the page number come from the address, typed by anybody:
 * anything that is not one of the five lists shows the products that wait, a page that is not one shows the first, and one past the last the last.
 */
export function myQueue(asked: { show?: unknown; page?: unknown } = {}) {
  const [show, page] = [shown.parse(asked.show), numbered.parse(asked.page)]
  return orResting(async () => {
    const actor = await getActor()
    const queue = await readQueue(actor, show === 'ratings' ? {} : { status: show, page })
    return { ...queue, show, ratings: show === 'ratings' && !queue.refused ? await readRatings(actor, { page }) : undefined }
  })
}

/** One product of the visitor's own sandbox as its admin judges it. Its name comes from the address and is held to the shape of one before anything is asked; any other is a product that is not there. */
export function myReview(asked: { slug?: unknown } = {}) {
  const product = named.parse(asked.slug)
  return orResting(async () => (product ? readForReview(await getActor(), { product }) : { refused: 'missing' as const }))
}

/** How many products and shops of the visitor's own sandbox wait for its admin: two counts for the overview, with no product and no shop read. */
export function myWaiting() {
  return orResting(async () => countWaiting(await getActor()))
}

/** The shops of the visitor's own sandbox, all or those in the state the address names; a state that is not one shows every shop. */
export function myShops(asked: { status?: unknown } = {}) {
  const status = shopState.parse(asked.status)
  return orResting(async () => ({ ...(await readShops(await getActor(), { status })), status }))
}

/** A page of the audit log of the visitor's own sandbox. The page number comes from the address: one that is no page shows the first, one past the last shows the last. */
export function myAudit(asked: { page?: unknown } = {}) {
  const page = numbered.parse(asked.page)
  return orResting(async () => {
    const actor = await getActor()
    const first = await readAudit(actor, { page })
    const pages = Math.max(1, Math.ceil(first.held / auditToAPage))
    const shown = page > pages ? await readAudit(actor, { page: pages }) : first
    return { ...shown, page: Math.min(page, pages), pages }
  })
}

/** The categories of the visitor's own sandbox in the order the market shows them, and how many more it may hold. */
export function myCategories() {
  return orResting(async () => readCategories(await getActor()))
}

/** The codes of the visitor's own sandbox, and how many more it may hold. */
export function myVouchers() {
  return orResting(async () => readAllVouchers(await getActor()))
}

/** A page of every order of the visitor's own sandbox, all or those in the state the address names; a state that is not one shows every order, a page that is not one shows the first. */
export function myOrders(asked: { status?: unknown; page?: unknown } = {}) {
  const [status, page] = [orderState.parse(asked.status), numbered.parse(asked.page)]
  return orResting(async () => ({ ...(await readAllOrders(await getActor(), { status, page })), status }))
}
