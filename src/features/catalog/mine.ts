import { cache } from 'react'
import { getVisitor, orResting } from '../../server/auth/actor'
import { ownCatalog, ownHome, ownWords } from '../../server/data'

const ofTheVisitor = <Own>(read: (sandboxId: string) => Promise<Own>) =>
  cache(async () => {
    const answer = await orResting(async () => {
      const visitor = await getVisitor()
      return visitor && { own: await read(visitor.sandboxId) }
    })
    return answer && 'own' in answer ? answer.own : undefined
  })

/**
 * The catalogue of the visitor's own sandbox, read once for this request and kept in no cache: what a seller of that sandbox changed is in it.
 * Nothing for a visitor who has no sandbox, or while the database rests: they are shown the template's, which costs the database nothing.
 */
export const myCatalog = ofTheVisitor(ownCatalog)

/** The home page's shelves in the visitor's own sandbox, under the same rule. */
export const myHome = ofTheVisitor(ownHome)

/**
 * The own words of one product or shop of the visitor's own sandbox, read for this request alone. Asked only for a name that was found in the catalogue of that sandbox, never for one an address made up.
 * Nothing for a visitor who has no sandbox, or while the database rests.
 */
export async function myWords(of: 'products' | 'shops', slug: string) {
  const answer = await orResting(async () => {
    const visitor = await getVisitor()
    return visitor && { own: await ownWords(visitor.sandboxId, of, slug) }
  })
  return answer && 'own' in answer ? answer.own : undefined
}
