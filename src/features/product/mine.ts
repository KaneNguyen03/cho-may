import { z } from 'zod'
import { getVisitor, orResting } from '../../server/auth/actor'
import { ownReviews, templateReviewsWith } from '../../server/data'

const numbered = z.coerce.number().int().min(1).max(1_000).catch(1)

/** The page of ratings an address asks for, typed by anybody: anything that is not a whole number from 1 to 1.000 is the first page. */
export const ratingsPage = (asked: unknown) => numbered.parse(asked)

/**
 * A page of one product's ratings: from the visitor's own sandbox when the catalogue the product was found in is theirs, read for this request alone and kept in no cache;
 * from the template otherwise, which costs the database nothing once that page is kept. The product is one the catalogue lists, never a name taken from the address.
 * A page that cannot be read while the database rests shows no ratings; it is never an error. This is asked for a request only: a page written ahead reads the template itself, and stops the build if it cannot.
 */
export async function ratingsOf(product: string, asked: unknown, own: boolean) {
  const page = ratingsPage(asked)
  const answer = await orResting(async () => {
    if (!own) return { rated: await templateReviewsWith(product, page) }
    const visitor = await getVisitor()
    return visitor && { rated: await ownReviews(visitor.sandboxId, product, page) }
  })
  return answer && 'rated' in answer ? answer.rated : undefined
}
