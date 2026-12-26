'use client'

import { useActionState, useEffect, useRef } from 'react'
import { Alert } from '../../ui/Alert'
import { Button } from '../../ui/Button'
import { Field } from '../../ui/Field'
import type { AccountState } from './actions'

type AccountFormProps = {
  act: (state: AccountState, form: FormData) => Promise<AccountState>
  locale: string
  newAccount: boolean
  text: Record<'name' | 'email' | 'password' | 'passwordHint' | 'submit', string>
  refusals: Record<string, string>
}

export function AccountForm({ act, locale, newAccount, text, refusals }: AccountFormProps) {
  const [state, send, pending] = useActionState(act, {})
  const taken = state.refused === 'taken'
  const wrong = (field: string) => (state.fields?.includes(field) ? refusals[field] : undefined)
  const form = useRef<HTMLFormElement>(null)
  useEffect(() => form.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus(), [state])
  return (
    <form ref={form} action={send} className="mt-7 grid max-w-md gap-5">
      <input type="hidden" name="locale" value={locale} />
      {state.refused && !taken && (
        <Alert tone="error">{refusals[state.refused] ?? refusals.unavailable}</Alert>
      )}
      {newAccount && (
        <Field label={text.name} name="name" autoComplete="nickname" maxLength={60} required defaultValue={state.typed?.name} error={wrong('name')} />
      )}
      <Field
        label={text.email}
        name="email"
        type="email"
        autoComplete="email"
        maxLength={254}
        required
        defaultValue={state.typed?.email}
        error={taken ? refusals.taken : wrong('email')}
      />
      <Field
        label={text.password}
        name="password"
        type="password"
        autoComplete={newAccount ? 'new-password' : 'current-password'}
        minLength={newAccount ? 8 : undefined}
        maxLength={128}
        required
        hint={newAccount ? text.passwordHint : undefined}
        error={wrong('password')}
      />
      <Button type="submit" pending={pending} className="justify-self-start">
        {text.submit}
      </Button>
    </form>
  )
}
