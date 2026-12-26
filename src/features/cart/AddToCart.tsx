'use client'

import Link from 'next/link'
import { useActionState, useEffect, useRef } from 'react'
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
  const hadRoom = useRef(room > 0)
  const toTheCart = useRef<HTMLAnchorElement>(null)
  useEffect(() => {
    if (hadRoom.current && room < 1) toTheCart.current?.focus()
    hadRoom.current = room > 0
  }, [room])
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
      <p role="status" className="empty:absolute">
        {held > 0 && (
          <span className="block border-l-3 border-pine bg-card px-4 py-2">
            {text.held} {room < 1 && `${text.full} `}
            <Link ref={toTheCart} href={cartHref} className="tap inline-flex items-center font-semibold text-pine underline decoration-[1.5px] underline-offset-[5px] hover:text-ink">
              {text.view}
            </Link>
          </span>
        )}
      </p>
      {state.refused && <Alert tone="error">{refusals[state.refused] ?? refusals.unavailable}</Alert>}
    </form>
  )
}
