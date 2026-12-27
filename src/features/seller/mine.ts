import { cache } from 'react'
import { z } from 'zod'
import { productStatuses } from '../../domain/states'
import { getActor, orResting } from '../../server/auth/actor'
import { readProduct, readProducts } from '../../server/data/products'
import { library, readShop } from '../../server/data/shops'
import { photo } from '../home/photos'

const state = z.enum(productStatuses).optional().catch(undefined)
const address = z.string().max(120).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
export const messages = ['created', 'pending', 'saved'] as const
const message = z.enum(messages).optional().catch(undefined)

/** The licensed library as a form shows it: each photograph with the file to show and the words for it. */
export const pictures = library.flatMap(({ photo: name, alt }) => {
  const file = photo(name)
  return file ? [{ photo: name, alt, ...file }] : []
})

/** Who the visitor is in the seller area and the shop they own, read once for this request and kept nowhere between requests. */
export const mySellerHome = cache(async () =>
  orResting(async () => {
    const actor = await getActor()
    return { role: actor?.role, ...(await readShop(actor)) }
  }),
)

/**
 * The products of the visitor's own shop. The state and the message come from the address, typed by anybody:
 * a state that is not one shows every product, and a message that is not one shows none.
 */
export function myProducts(asked: { status?: unknown; done?: unknown } = {}) {
  const [status, done] = [state.parse(asked.status), message.parse(asked.done)]
  return orResting(async () => ({ ...(await readProducts(await getActor(), { status })), status, done }))
}

/** What the product form needs, and the product an address names if it is one of the visitor's own shop. A name that is not an address reaches no query. */
export function myProductForm(asked?: unknown) {
  const product = asked === undefined ? undefined : address.safeParse(asked)
  if (product && !product.success) return Promise.resolve({ categories: [], room: 0, uploads: [], uploadsLeft: 0, refused: 'missing' as const })
  return orResting(async () => readProduct(await getActor(), { product: product?.data }))
}
