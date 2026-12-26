'use client'

import { unstable_rethrow } from 'next/navigation'
import { useActionState, useEffect, useRef, type ReactNode } from 'react'
import { Alert } from '../../ui/Alert'
import { Button, ButtonLink } from '../../ui/Button'
import { Radio } from '../../ui/Choice'
import { Field, Select } from '../../ui/Field'
import type { CheckoutState, Typed } from './actions'

type Words = 'address' | 'addressNote' | 'recipient' | 'phone' | 'phoneHint' | 'line' | 'province' | 'chooseProvince' | 'payment' | 'cod' | 'codNote' | 'wallet' | 'walletNote' | 'summary' | 'place' | 'placing' | 'toCart'

type CheckoutFormProps = {
  act: (state: CheckoutState, form: FormData) => Promise<CheckoutState>
  locale: string
  press: string
  seen: string
  saved?: Partial<Typed>
  provinces: readonly string[]
  text: Record<Words, string>
  wrong: Record<string, string>
  said: Record<string, string>
  totals: ReactNode
  children: ReactNode
}

const heading = 'border-b border-ink pb-1.5 font-serif text-2xl/display font-semibold'
const note = 'pl-8 text-sm text-muted'
const asTyped = (form: FormData) => Object.fromEntries(['recipient', 'phone', 'line', 'province', 'payment'].map((field) => [field, String(form.get(field) ?? '')])) as Typed

export function CheckoutForm({ act, locale, press, seen, saved, provinces, text, wrong, said, totals, children }: CheckoutFormProps) {
  const [state, send, pending] = useActionState(async (before: CheckoutState, form: FormData): Promise<CheckoutState> => {
    try {
      return await act(before, form)
    } catch (error) {
      unstable_rethrow(error)
      return { refused: 'unsure', typed: asTyped(form) }
    }
  }, {})
  const form = useRef<HTMLFormElement>(null)
  useEffect(() => form.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus(), [state])
  const typed = { ...saved, ...state.typed }
  const marked = (field: string) => (state.fields?.includes(field) ? wrong[field] : undefined)
  return (
    <form ref={form} action={send} aria-busy={pending || undefined} className="mt-8 grid gap-10 lg:grid-cols-[1fr_22rem] lg:items-start lg:gap-16">
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="key" value={press} />
      <input type="hidden" name="seen" value={seen} />
      <div className="grid gap-10">
        <section aria-labelledby="dia-chi">
          <h2 id="dia-chi" className={heading}>
            {text.address}
          </h2>
          <p className="mt-2 text-sm text-muted">{text.addressNote}</p>
          <div className="mt-5 grid gap-5 lg:grid-cols-2">
            <Field label={text.recipient} name="recipient" autoComplete="name" maxLength={60} required defaultValue={typed.recipient} error={marked('recipient')} />
            <Field label={text.phone} name="phone" type="tel" autoComplete="tel" maxLength={20} required hint={text.phoneHint} defaultValue={typed.phone} error={marked('phone')} />
            <div className="lg:col-span-2">
              <Field label={text.line} name="line" autoComplete="street-address" maxLength={200} required defaultValue={typed.line} error={marked('line')} />
            </div>
            <Select label={text.province} name="province" autoComplete="address-level1" required defaultValue={typed.province ?? ''} error={marked('province')}>
              <option value="">{text.chooseProvince}</option>
              {provinces.map((province) => (
                <option key={province}>{province}</option>
              ))}
            </Select>
          </div>
        </section>
        <section aria-labelledby="thanh-toan">
          <h2 id="thanh-toan" className={heading}>
            {text.payment}
          </h2>
          <div role="radiogroup" aria-labelledby="thanh-toan" className="mt-4 grid gap-3">
            <div>
              <Radio name="payment" value="cod" label={text.cod} aria-describedby="tra-khi-nhan" defaultChecked={typed.payment !== 'wallet'} />
              <p id="tra-khi-nhan" className={note}>
                {text.codNote}
              </p>
            </div>
            <div>
              <Radio name="payment" value="wallet" label={text.wallet} aria-describedby="tra-bang-vi" defaultChecked={typed.payment === 'wallet'} />
              <p id="tra-bang-vi" className={note}>
                {text.walletNote}
              </p>
            </div>
          </div>
        </section>
        {children}
      </div>
      <section aria-labelledby="tong" className="border-y border-ink py-5 lg:sticky lg:top-6">
        <h2 id="tong" className="font-serif text-xl/name font-semibold">
          {text.summary}
        </h2>
        {totals}
        {state.refused && (
          <div className="mt-4">
            <Alert tone="error">{said[state.refused] ?? said.unavailable}</Alert>
          </div>
        )}
        <Button type="submit" pending={pending} className="mt-4 w-full">
          {text.place}
        </Button>
        <p role="status" className="mt-2 text-sm text-muted empty:hidden">
          {pending && text.placing}
        </p>
        <p className="mt-1">
          <ButtonLink href={`/${locale}/cart`} variant="quiet">
            {text.toCart}
          </ButtonLink>
        </p>
      </section>
    </form>
  )
}
