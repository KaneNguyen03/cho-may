'use server'

import { refresh } from 'next/cache'
import { getActor, orResting } from '../../server/auth/actor'
import { cancelOrder, type CancelAnswer } from '../../server/data/orders'

export type CancelState = { refused?: string }

export async function cancel(_: CancelState, form: FormData): Promise<CancelState> {
  if (!(form instanceof FormData)) return { refused: 'unavailable' }
  const id = form.get('id')
  const answer: { cancelled?: string; refused?: string } = await orResting<CancelAnswer>(async () => cancelOrder(await getActor(), { id: typeof id === 'string' ? id.slice(0, 40) : '' }))
  if (answer.refused === 'resting') return { refused: 'unsure' }
  if (answer.refused !== 'invalid') refresh()
  return answer.cancelled ? {} : { refused: answer.refused === 'invalid' ? 'unavailable' : (answer.refused ?? 'unavailable') }
}
