'use client'

import { unstable_rethrow, useRouter } from 'next/navigation'
import { useActionState, useEffect, useRef, useTransition, type ReactNode } from 'react'
import { Alert } from '../../ui/Alert'
import { Badge } from '../../ui/Badge'
import { Button, ButtonLink } from '../../ui/Button'
import { Radio } from '../../ui/Choice'
import { Field, Select } from '../../ui/Field'
import type { CheckoutState, Typed } from './actions'

type Words = 'address' | 'addressNote' | 'recipient' | 'phone' | 'phoneHint' | 'line' | 'province' | 'chooseProvince' | 'payment' | 'cod' | 'codNote' | 'wallet' | 'walletNote' | 'summary' | 'place' | 'placing' | 'toCart' | 'code' | 'codeLabel' | 'codeApply' | 'codeRemove' | 'codeUse' | 'codeOffers' | 'codeNone' | 'toOrders'

type CheckoutFormProps = {
  act: (state: CheckoutState, form: FormData) => Promise<CheckoutState>
  locale: string
  press: string
  seen: string
  code: { applied?: { code: string; note: string }; asked?: string; error?: string; offers: { code: string; note: string }[] }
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

export function CheckoutForm({ act, locale, press, seen, code, saved, provinces, text, wrong, said, totals, children }: CheckoutFormProps) {
  const [state, send, pending] = useActionState(async (before: CheckoutState, form: FormData): Promise<CheckoutState> => {
    try {
      return await act(before, form)
    } catch (error) {
      unstable_rethrow(error)
      return { refused: 'unsure', typed: asTyped(form) }
    }
  }, {})
  const form = useRef<HTMLFormElement>(null)
  const router = useRouter()
  const box = useRef<HTMLInputElement>(null)
  const tried = useRef(code.asked)
  const [applying, startApplying] = useTransition()
  const unapplied = () => {
    const typedCode = box.current?.value.trim().toUpperCase() ?? ''
    return typedCode && typedCode !== tried.current ? typedCode : undefined
  }
  const apply = (typedCode: string | undefined) => {
    if (!typedCode) return
    tried.current = typedCode
    startApplying(() => router.replace(`/${locale}/checkout?code=${encodeURIComponent(typedCode)}`, { scroll: false }))
  }
  useEffect(() => form.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus(), [state])
  const typed = { ...saved, ...state.typed }
  const marked = (field: string) => (state.fields?.includes(field) ? wrong[field] : undefined)
  return (
    <form
      ref={form}
      action={send}
      onSubmit={(event) => {
        const typedCode = unapplied()
        if (typedCode) event.preventDefault()
        apply(typedCode)
      }}
      aria-busy={pending || applying || undefined}
      className="mt-8 grid gap-10 lg:grid-cols-[1fr_22rem] lg:items-start lg:gap-16">
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="key" value={press} />
      <input type="hidden" name="seen" value={seen} />
      <input type="hidden" name="code" value={code.applied?.code ?? ''} />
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
        <section aria-labelledby="ma-giam-gia">
          <h2 id="ma-giam-gia" className={heading}>
            {text.code}
          </h2>
          {code.applied ? (
            <div className="mt-4 flex flex-wrap items-center justify-between gap-x-4">
              <p role="status">
                <Badge tone="wash">{code.applied.code}</Badge> {code.applied.note}
              </p>
              <ButtonLink href={`/${locale}/checkout`} replace scroll={false} prefetch={false} variant="quiet">
                {text.codeRemove}
              </ButtonLink>
            </div>
          ) : (
            <div className="mt-4 lg:max-w-md">
              <Field ref={box} label={text.codeLabel} autoComplete="off" autoCapitalize="characters" spellCheck={false} maxLength={20} defaultValue={code.asked ?? ''} error={code.error} />
              <Button variant="quiet" pending={applying} onClick={() => apply(box.current?.value.trim().toUpperCase())}>
                {text.codeApply}
              </Button>
            </div>
          )}
          {code.offers.length > 0 && (
            <>
              <h3 className="mt-4 font-semibold">{text.codeOffers}</h3>
              <ul className="mt-1 divide-y divide-line border-y border-line">
                {code.offers.map((offer) => (
                  <li key={offer.code} className="flex flex-wrap items-center justify-between gap-x-4 py-1">
                    <p>
                      <span className="font-semibold">{offer.code}</span> <span className="text-sm text-muted">{offer.note}</span>
                    </p>
                    <ButtonLink href={`/${locale}/checkout?code=${offer.code}`} replace scroll={false} prefetch={false} variant="quiet">
                      {text.codeUse} <span className="sr-only">{offer.code}</span>
                    </ButtonLink>
                  </li>
                ))}
              </ul>
            </>
          )}
          {code.offers.length === 0 && !code.applied && <p className="mt-3 text-sm text-muted">{text.codeNone}</p>}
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
            {state.refused === 'placed' && (
              <ButtonLink href={`/${locale}/orders`} variant="quiet">
                {text.toOrders}
              </ButtonLink>
            )}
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
