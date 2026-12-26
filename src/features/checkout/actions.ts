'use server'

import { refresh } from 'next/cache'
import { redirect } from 'next/navigation'
import { defaultLocale, isLocale } from '../../i18n/locales'
import { getActor, orResting } from '../../server/auth/actor'
import { orderAsShown, type Ordered } from './mine'

export type Typed = Record<'recipient' | 'phone' | 'line' | 'province' | 'payment', string>
export type CheckoutState = { refused?: string; fields?: string[]; typed?: Typed }

const typed = (form: FormData, field: string, longest: number) => {
  const value = form.get(field)
  return typeof value === 'string' ? value.slice(0, longest) : ''
}

export async function order(_: CheckoutState, form: FormData): Promise<CheckoutState> {
  if (!(form instanceof FormData)) return { refused: 'unavailable' }
  const address = { recipient: typed(form, 'recipient', 61), phone: typed(form, 'phone', 21), line: typed(form, 'line', 201), province: typed(form, 'province', 40) }
  const asked = { key: typed(form, 'key', 40), payment: typed(form, 'payment', 10), seen: typed(form, 'seen', 64), code: typed(form, 'code', 21), address }
  const answer: Omit<Ordered, 'refused'> & { refused?: string } = await orResting<Ordered>(async () => orderAsShown(await getActor(), asked))
  if (answer.checkout) {
    const locale = typed(form, 'locale', 5)
    refresh()
    redirect(`/${isLocale(locale) ? locale : defaultLocale}/checkout/done?id=${answer.checkout.id}`)
  }
  const fields = (answer.fields ?? []).filter((field) => field.startsWith('address.')).map((field) => field.slice('address.'.length))
  const outcomeUnknown = answer.refused === 'resting'
  if (!outcomeUnknown && answer.refused !== 'invalid') refresh()
  const refused = outcomeUnknown ? 'unsure' : answer.refused === 'invalid' && fields.length === 0 ? 'unavailable' : (answer.refused ?? 'unavailable')
  return { refused, fields, typed: { ...address, payment: asked.payment } }
}
