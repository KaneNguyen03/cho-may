'use server'

import { refresh } from 'next/cache'
import { clientAddress, getActor, keepSession, orResting, sessionHash } from '../../server/auth/actor'
import { templateCatalogWith } from '../../server/data'
import { addToCart, removeFromCart, setQuantity } from '../../server/data/cart'
import { enterAs, readVisitor } from '../../server/data/users'

export type CartState = { refused?: string; quantity?: number }

const typed = (form: FormData, field: string) => {
  const value = form.get(field)
  return typeof value === 'string' ? value : ''
}

async function addAsABuyer(asked: { product: string; quantity: string }) {
  const tried = await addToCart(await getActor(), asked)
  if (tried.refused !== 'nobody') return tried
  const mine = await sessionHash()
  if (!mine && !(await templateCatalogWith('products', asked.product))) return { refused: 'gone' }
  const entered = await enterAs(mine, 'buyer', await clientAddress())
  if (!entered.session) return { refused: entered.refused ?? 'unavailable' }
  await keepSession(entered.session)
  return addToCart((await readVisitor(entered.session.tokenHash))?.actor, asked)
}

export async function changeCart(_: CartState, form: FormData): Promise<CartState> {
  if (!(form instanceof FormData)) return { refused: 'unavailable' }
  const asked = { product: typed(form, 'product'), quantity: typed(form, 'quantity') }
  const how = form.get('do')
  const { refused, ...answer }: CartState = await orResting<CartState>(async () => {
    if (how === 'remove') return removeFromCart(await getActor(), asked)
    if (how === 'set') return setQuantity(await getActor(), asked)
    return addAsABuyer(asked)
  })
  if (!refused) refresh()
  return { refused: refused === 'invalid' ? 'unavailable' : refused, quantity: answer.quantity }
}
