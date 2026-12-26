import { cache } from 'react'
import { getActor, getVisitor, orResting } from '../../server/auth/actor'
import { ownOffer } from '../../server/data'
import { readCart, type CartLine } from '../../server/data/cart'

/** How many of a line can be bought now: none of a product that is no longer sold, and no more than its stock. */
export const counted = (line: CartLine) => (line.listed ? Math.min(line.quantity, line.stock) : 0)

/** The visitor's own cart, asked once for each request and kept nowhere between requests. */
export const myCart = cache(async (): Promise<{ lines: CartLine[]; refused?: string }> => {
  const answer = await orResting(async () => readCart(await getActor()))
  return 'lines' in answer ? answer : { lines: [], refused: answer.refused }
})

/**
 * What the visitor's own sandbox asks for a product and how many it has left, read for this request alone.
 * Nothing for a visitor who has no sandbox, or while the database rests: they are shown the template's.
 */
export const myOffer = cache(async (slug: string) => {
  const answer = await orResting(async () => {
    const visitor = await getVisitor()
    return visitor && { own: await ownOffer(visitor.sandboxId, slug) }
  })
  return answer && 'own' in answer ? answer : undefined
})
