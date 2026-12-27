'use server'

import { refresh } from 'next/cache'
import { getActor, orResting } from '../../server/auth/actor'
import { longestDetail } from '../../server/data/audit'
import { changeCategory } from '../../server/data/categories'
import { moveOrder } from '../../server/data/orders'
import { moveProduct } from '../../server/data/products'
import { hideReview } from '../../server/data/reviews'
import { moveShop } from '../../server/data/shops'
import { reactivateUser, suspendUser, type Actor } from '../../server/data/users'
import { changeVoucher } from '../../server/data/vouchers'

export type AdminState = { refused?: string; fields?: string[]; done?: string; typed?: Record<string, string> }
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
  cancelOrder: (actor, form, reason) => moveOrder(actor, { id: typedIn(form, 'order', 40), to: 'cancelled', reason }),
  moveUp: (actor, form) => changeCategory(actor, { do: 'up', category: typedIn(form, 'category', 130) }),
  moveDown: (actor, form) => changeCategory(actor, { do: 'down', category: typedIn(form, 'category', 130) }),
  deleteCategory: (actor, form) => changeCategory(actor, { do: 'delete', category: typedIn(form, 'category', 130) }),
  switchOff: (actor, form) => changeVoucher(actor, { do: 'disable', code: typedIn(form, 'code', 40) }),
}

const amount = (typed: string) => (/^(?:\d{1,10}|\d{1,3}(?:[ .,]\d{3}){1,3})$/.test(typed.trim()) ? Number(typed.replace(/[ .,]/g, '')) : Number.NaN)
const forms: Record<string, { fields: Record<string, number>; send: (actor: Actor | undefined, typed: Record<string, string>) => Promise<Answer> }> = {
  newCategory: { fields: { name: 400 }, send: (actor, { name }) => changeCategory(actor, { do: 'create', name }) },
  renameCategory: { fields: { category: 130, name: 400 }, send: (actor, { category, name }) => changeCategory(actor, { do: 'rename', category, name }) },
  newVoucher: {
    fields: { code: 40, kind: 10, value: 20, maxDiscountVnd: 20, minSpendVnd: 20, usageLimit: 20, starts: 10, ends: 10 },
    send: (actor, typed) =>
      changeVoucher(actor, {
        do: 'create',
        code: typed.code,
        kind: typed.kind,
        value: amount(typed.value),
        maxDiscountVnd: typed.maxDiscountVnd.trim() ? amount(typed.maxDiscountVnd) : null,
        minSpendVnd: amount(typed.minSpendVnd),
        usageLimit: amount(typed.usageLimit),
        starts: typed.starts,
        ends: typed.ends,
      }),
  },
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

/**
 * Every form of the admin area that is typed into: a new category, a category's new name, a new code. The form says which it is in its `do` field; each field it may carry is cut short,
 * an amount is read as the digits typed, and the one data function of that change decides everything else. What was typed comes back with a refusal, so nothing has to be typed twice.
 */
export async function write(_: AdminState, form: FormData): Promise<AdminState> {
  if (!(form instanceof FormData)) return { refused: 'missing' }
  const what = typedIn(form, 'do', 20)
  if (!Object.hasOwn(forms, what)) return { refused: 'missing' }
  const typed = Object.fromEntries(Object.entries(forms[what].fields).map(([field, longest]) => [field, typedIn(form, field, longest)]))
  const answer = await orResting<Answer>(async () => forms[what].send(await getActor(), typed))
  if (answer.refused === 'resting') return { refused: 'unsure', typed }
  if (answer.refused !== 'invalid') refresh()
  if (answer.refused) return { refused: answer.refused, fields: 'fields' in answer ? answer.fields : undefined, typed }
  return { done: what }
}
