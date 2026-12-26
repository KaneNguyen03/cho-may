'use client'

import { startTransition, useActionState, useEffect, useOptimistic, useRef } from 'react'
import { Button } from '../../ui/Button'
import { QuantityStepper } from '../../ui/QuantityStepper'
import type { CartState } from './actions'

type LineControlsProps = {
  act: (state: CartState, form: FormData) => Promise<CartState>
  product: string
  quantity: number
  most: number
  labels: Record<'quantity' | 'decrease' | 'increase' | 'remove' | 'removeNamed' | 'removed', string>
  refusals: Record<string, string>
}

export function LineControls({ act, product, quantity, most, labels, refusals }: LineControlsProps) {
  const [state, send, pending] = useActionState(act, {})
  const [shown, show] = useOptimistic(quantity)
  const gone = useRef<{ page: Element | null; said: string }>(undefined)
  useEffect(() => {
    if (state.refused) gone.current = undefined
  }, [state])
  useEffect(
    () => () => {
      const { page, said } = gone.current ?? {}
      page?.querySelector<HTMLElement>('h1')?.focus()
      const line = page?.querySelector('[role=status]')
      if (line && said) line.textContent = said
    },
    [],
  )
  const change = (wanted: number) =>
    startTransition(() => {
      const form = new FormData()
      for (const [name, value] of Object.entries({ do: 'set', product, quantity: String(wanted) })) form.set(name, value)
      show(wanted)
      send(form)
    })
  return (
    <form action={send} aria-busy={pending || undefined} className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2">
      <input type="hidden" name="product" value={product} />
      {most > 0 && <QuantityStepper labels={labels} max={most} value={shown} onChange={change} />}
      <Button
        type="submit"
        name="do"
        value="remove"
        variant="quiet"
        aria-label={labels.removeNamed}
        onClick={(event) => {
          gone.current = { page: event.currentTarget.closest('main'), said: labels.removed }
        }}
      >
        {labels.remove}
      </Button>
      {state.refused && (
        <p role="alert" className="basis-full text-sm font-medium text-brick">
          {refusals[state.refused] ?? refusals.unavailable}
        </p>
      )}
    </form>
  )
}
