import { cache } from 'react'
import { getActor, orResting } from '../../server/auth/actor'
import { readCart, type CartLine } from '../../server/data/cart'

/** How many of a line can be bought now: none of a product that is no longer sold, and no more than its stock. */
export const counted = (line: CartLine) => (line.listed ? Math.min(line.quantity, line.stock) : 0)

/** The visitor's own cart, asked once for each request and kept nowhere between requests. */
export const myCart = cache(async (): Promise<{ lines: CartLine[]; refused?: string }> => {
  const answer = await orResting(async () => readCart(await getActor()))
  return 'lines' in answer ? answer : { lines: [], refused: answer.refused }
})
