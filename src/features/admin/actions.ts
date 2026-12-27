'use server'

import { refresh } from 'next/cache'
import { getActor, orResting } from '../../server/auth/actor'
import { longestDetail } from '../../server/data/audit'
import { reactivateUser, suspendUser, type UserAnswer } from '../../server/data/users'

export type AdminState = { refused?: string; done?: string; typed?: { reason: string } }

const typedIn = (form: FormData, field: string, longest: number) => {
  const value = form.get(field)
  return typeof value === 'string' ? value.slice(0, longest) : ''
}

export async function changeUser(_: AdminState, form: FormData): Promise<AdminState> {
  if (!(form instanceof FormData)) return { refused: 'missing' }
  const [user, what] = [typedIn(form, 'user', 40), form.get('do')]
  const typed = { reason: typedIn(form, 'reason', longestDetail * 8) }
  if (what !== 'suspend' && what !== 'reactivate') return { refused: 'missing' }
  const answer: Omit<UserAnswer, 'refused'> & { refused?: string } = await orResting<UserAnswer>(async () => {
    const actor = await getActor()
    return what === 'suspend' ? suspendUser(actor, { user, reason: typed.reason }) : reactivateUser(actor, { user })
  })
  if (answer.refused === 'resting') return { refused: 'unsure', typed }
  if (answer.refused !== 'invalid') refresh()
  if (answer.refused) return { refused: answer.refused === 'invalid' ? (answer.fields?.includes('reason') ? 'reason' : 'missing') : answer.refused, typed }
  return { done: answer.status }
}
