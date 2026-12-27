'use server'

import { refresh } from 'next/cache'
import { getActor, orResting } from '../../server/auth/actor'
import { longestDetail } from '../../server/data/audit'
import { moveProduct } from '../../server/data/products'
import { hideReview } from '../../server/data/reviews'
import { moveShop } from '../../server/data/shops'
import { reactivateUser, suspendUser, type Actor } from '../../server/data/users'

export type AdminState = { refused?: string; done?: string; typed?: { reason: string } }
type Answer = { refused?: string; fields?: string[] }

const typedIn = (form: FormData, field: string, longest: number) => {
  const value = form.get(field)
  return typeof value === 'string' ? value.slice(0, longest) : ''
}

const changes: Record<string, (actor: Actor | undefined, form: FormData, reason: string) => Promise<Answer>> = {
  suspend: (actor, form, reason) => suspendUser(actor, { user: typedIn(form, 'user', 40), reason }),
  reactivate: (actor, form) => reactivateUser(actor, { user: typedIn(form, 'user', 40) }),
  approve: (actor, form) => moveProduct(actor, { product: typedIn(form, 'product', 120), seen: typedIn(form, 'seen', 64), to: 'active' }),
  reject: (actor, form, reason) => moveProduct(actor, { product: typedIn(form, 'product', 120), seen: typedIn(form, 'seen', 64), to: 'rejected', reason }),
  takeDown: (actor, form, reason) => moveProduct(actor, { product: typedIn(form, 'product', 120), seen: typedIn(form, 'seen', 64), to: 'rejected', reason }),
  openShop: (actor, form) => moveShop(actor, { shop: typedIn(form, 'shop', 120), to: 'active' }),
  rejectShop: (actor, form, reason) => moveShop(actor, { shop: typedIn(form, 'shop', 120), to: 'rejected', reason }),
  suspendShop: (actor, form, reason) => moveShop(actor, { shop: typedIn(form, 'shop', 120), to: 'suspended', reason }),
  hideRating: (actor, form, reason) => hideReview(actor, { review: typedIn(form, 'review', 40), reason }),
}

/**
 * Every change an admin makes from a form of the admin area. The form says what to do in its `do` field, and what it names is cut short and handed to the one data function of that change,
 * which decides everything: who asks comes from the session alone. The page is read again unless the form itself was wrong.
 */
export async function change(_: AdminState, form: FormData): Promise<AdminState> {
  if (!(form instanceof FormData)) return { refused: 'missing' }
  const what = typedIn(form, 'do', 20)
  const typed = { reason: typedIn(form, 'reason', longestDetail * 8) }
  if (!Object.hasOwn(changes, what)) return { refused: 'missing' }
  const answer = await orResting<Answer>(async () => changes[what](await getActor(), form, typed.reason))
  if (answer.refused === 'resting') return { refused: 'unsure', typed }
  if (answer.refused !== 'invalid') refresh()
  if (answer.refused) return { refused: answer.refused === 'invalid' ? (answer.fields?.includes('reason') ? 'reason' : 'missing') : answer.refused, typed }
  return { done: what }
}
