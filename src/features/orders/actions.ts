'use server'

import { refresh } from 'next/cache'
import { getActor, orResting } from '../../server/auth/actor'
import { cancelOrder, type CancelAnswer } from '../../server/data/orders'
import { longestReview, writeReview, type ReviewAnswer } from '../../server/data/reviews'

export type CancelState = { refused?: string }

export async function cancel(_: CancelState, form: FormData): Promise<CancelState> {
  if (!(form instanceof FormData)) return { refused: 'unavailable' }
  const id = form.get('id')
  const answer: { cancelled?: string; refused?: string } = await orResting<CancelAnswer>(async () => cancelOrder(await getActor(), { id: typeof id === 'string' ? id.slice(0, 40) : '' }))
  if (answer.refused === 'resting') return { refused: 'unsure' }
  if (answer.refused !== 'invalid') refresh()
  return answer.cancelled ? {} : { refused: answer.refused === 'invalid' ? 'unavailable' : (answer.refused ?? 'unavailable') }
}

export type RateState = { refused?: string; typed?: { rating: string; body: string } }

export async function rate(_: RateState, form: FormData): Promise<RateState> {
  if (!(form instanceof FormData)) return { refused: 'unavailable' }
  const sent = (field: string, longest: number) => {
    const value = form.get(field)
    return typeof value === 'string' ? value.slice(0, longest) : ''
  }
  const typed = { rating: sent('rating', 2), body: sent('body', longestReview * 8) }
  const stars = /^[1-5]$/.test(typed.rating) ? Number(typed.rating) : Number.NaN
  const answer: Omit<ReviewAnswer, 'refused'> & { refused?: string } = await orResting<ReviewAnswer>(async () => writeReview(await getActor(), { item: sent('item', 40), rating: stars, body: typed.body }))
  if (answer.refused === 'resting') return { refused: 'unsure', typed }
  if (answer.refused !== 'invalid') refresh()
  return answer.refused ? { refused: answer.refused, typed } : {}
}
