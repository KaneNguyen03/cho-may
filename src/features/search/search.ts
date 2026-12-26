import { z } from 'zod'
import { closeEnough, foldQuery, tidyQuery, wordSimilarity } from '../../domain/text'
import type { CatalogProduct } from '../../server/data'

const address = z.object({ q: z.string().transform(tidyQuery).catch('') })

export function parseSearch(asked: unknown) {
  const parsed = address.safeParse(asked)
  return parsed.success ? parsed.data.q : ''
}

export function matching(products: CatalogProduct[], query: string) {
  const wanted = foldQuery(query)
  return products
    .map((product) => ({ product, likeness: wordSimilarity(wanted, product.titleFolded) }))
    .filter(({ likeness }) => likeness >= closeEnough)
    .toSorted((a, b) => b.likeness - a.likeness || b.product.soldCount - a.product.soldCount)
    .map(({ product }) => product)
}
