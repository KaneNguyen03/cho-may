'use client'

import Link from 'next/link'
import { useActionState } from 'react'
import { Alert } from '../../ui/Alert'
import { Button } from '../../ui/Button'
import { QuantityStepper } from '../../ui/QuantityStepper'
import type { CartState } from './actions'

type AddToCartProps = {
  act: (state: CartState, form: FormData) => Promise<CartState>
  product: string
  most: number
  held: number
  cartHref: string
  text: Record<'quantity' | 'decrease' | 'increase' | 'add' | 'held' | 'full' | 'view', string>
  refusals: Record<string, string>
}

export function AddToCart({ act, product, most, held, cartHref, text, refusals }: AddToCartProps) {
  const [state, send, pending] = useActionState(act, {})
  const room = most - held
  return (
    <form action={send} className="mt-5 grid gap-3">
      <input type="hidden" name="product" value={product} />
      {room > 0 && (
        <div className="flex flex-wrap items-center gap-3">
          <QuantityStepper key={held} labels={text} max={room} name="quantity" />
          <Button type="submit" name="do" value="add" pending={pending}>
            {text.add}
          </Button>
        </div>
      )}
      <p role="status" className="border-l-3 border-pine bg-card px-4 py-2 empty:hidden">
        {held > 0 && (
          <>
            {text.held} {room < 1 && `${text.full} `}
            <Link href={cartHref} className="tap inline-flex items-center font-semibold text-pine underline decoration-[1.5px] underline-offset-[5px] hover:text-ink">
              {text.view}
            </Link>
          </>
        )}
      </p>
      {state.refused && <Alert tone="error">{refusals[state.refused] ?? refusals.unavailable}</Alert>}
    </form>
  )
}
