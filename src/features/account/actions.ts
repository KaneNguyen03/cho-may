'use server'

import { redirect } from 'next/navigation'
import { defaultLocale, isLocale } from '../../i18n/locales'
import { clientAddress, keepSession, orResting, sessionHash } from '../../server/auth/actor'
import { register, signIn, type Answer } from '../../server/data/users'

export type AccountState = { refused?: string; fields?: string[]; typed?: { name: string; email: string } }

const typed = (form: FormData, field: string) => {
  const value = form.get(field)
  return typeof value === 'string' ? value : ''
}

async function answered(form: FormData, work: (mine: string | undefined, address: string) => Promise<Answer>): Promise<AccountState> {
  const { session, refused, fields }: Omit<Answer, 'refused'> & { refused?: string } = await orResting<Answer>(async () => work(await sessionHash(), await clientAddress()))
  if (session) await keepSession(session)
  if (refused) return { refused, fields, typed: { name: typed(form, 'name').slice(0, 60), email: typed(form, 'email').slice(0, 254) } }
  const locale = typed(form, 'locale')
  redirect(`/${isLocale(locale) ? locale : defaultLocale}`)
}

export async function signInWith(_: AccountState, form: FormData): Promise<AccountState> {
  if (!(form instanceof FormData)) return { refused: 'unavailable' }
  return answered(form, (mine, address) => signIn(mine, { email: typed(form, 'email'), password: typed(form, 'password') }, address))
}

export async function registerWith(_: AccountState, form: FormData): Promise<AccountState> {
  if (!(form instanceof FormData)) return { refused: 'unavailable' }
  const account = { name: typed(form, 'name'), email: typed(form, 'email'), password: typed(form, 'password') }
  return answered(form, (mine, address) => register(mine, account, address))
}
