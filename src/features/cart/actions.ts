'use server'

import { refresh } from 'next/cache'
import { clientAddress, getActor, keepSession, orResting, sessionHash } from '../../server/auth/actor'
import { addToCart, removeFromCart, setQuantity } from '../../server/data/cart'
import { enterAs, readVisitor } from '../../server/data/users'

export type CartState = { refused?: string; quantity?: number }

const typed = (form: FormData, field: string) => {
  const value = form.get(field)
  return typeof value === 'string' ? value : ''
}

async function buyer() {
  const actor = await getActor()
  if (actor) return { actor }
  const entered = await enterAs(await sessionHash(), 'buyer', await clientAddress())
  if (!entered.session) return { refused: entered.refused ?? 'unavailable' }
  await keepSession(entered.session)
  return { actor: (await readVisitor(entered.session.tokenHash))?.actor }
}

export async function changeCart(_: CartState, form: FormData): Promise<CartState> {
  const asked = { product: typed(form, 'product'), quantity: typed(form, 'quantity') }
  const how = form.get('do')
  const { refused, ...answer }: CartState = await orResting<CartState>(async () => {
    if (how === 'remove') return removeFromCart(await getActor(), asked)
    if (how === 'set') return setQuantity(await getActor(), asked)
    const entered = await buyer()
    return entered.refused ? { refused: entered.refused } : addToCart(entered.actor, asked)
  })
  if (!refused) refresh()
  return { refused: refused === 'invalid' ? 'unavailable' : refused, quantity: answer.quantity }
}
