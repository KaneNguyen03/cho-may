import { cache } from 'react'
import { z } from 'zod'
import { tidyQuery } from '../../domain/text'
import { getActor, orResting } from '../../server/auth/actor'
import { auditToAPage, readAudit } from '../../server/data/audit'
import { readUsers } from '../../server/data/users'

const numbered = z.coerce.number().int().min(1).max(1_000).catch(1)
const state = z.enum(['active', 'suspended']).optional().catch(undefined)
const words = z.string().transform(tidyQuery).catch('')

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
