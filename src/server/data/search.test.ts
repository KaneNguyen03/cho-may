import { sql } from 'drizzle-orm'
import { afterAll, beforeAll, expect, test } from 'vitest'
import golden from '../../../evals/golden/search.json'
import { writeTemplate } from '../../../seed/run.mjs'
import { template, templateId } from '../../../seed/template.mjs'
import { longestQuery } from '../../domain/text'
import { seededCatalog } from '../../features/catalog/testing'
import { matching } from '../../features/search/search'
import { migratedDatabase, noDatabase } from '../db/testing'
import { searchProducts } from './search'

const inMemory = (query: string) => matching(seededCatalog.products, query).map((product) => product.slug)
const lookAlike = { a: 'e', e: 'a', o: 'u', u: 'o', n: 'm', m: 'n', c: 'k', g: 'q' } as Record<string, string>
const mistyped = (word: string) => `${word.slice(0, -1)}${lookAlike[word.at(-1) ?? ''] ?? 'x'}`

let database: Awaited<ReturnType<typeof migratedDatabase>>
const found = (query: string, sandboxId = templateId) => searchProducts(database.db, sandboxId, query)

beforeAll(async () => {
  if (noDatabase) return
  database = await migratedDatabase()
  await writeTemplate(database.url)
})

afterAll(async () => {
  await database?.close()
})

test.skipIf(noDatabase).each(golden)('the golden query $query finds what it must, first, in the database', async ({ query, first, only }) => {
  const slugs = await found(query)
  expect(slugs.slice(0, first.length)).toEqual(first)
  if (only) expect(slugs).toHaveLength(first.length)
})

test.skipIf(noDatabase)('the database and the cached catalogue give the same answer, in the same order', { timeout: 120_000 }, async () => {
  const words = template.products.map((product) => product.title_folded.split(' '))
  const pairs = words.flatMap((title) => title.slice(1).map((word, index) => `${title[index]} ${word}`))
  const queries = new Set([...golden.map(({ query }) => query), ...words.flat(), ...pairs, ...words.flat().map(mistyped)])
  expect(queries.size).toBeGreaterThan(500)
  const answers = await Promise.all([...queries].map(async (query) => ({ query, stored: await found(query), cached: inMemory(query) })))
  expect(answers.filter(({ stored, cached }) => stored.join() !== cached.join())).toEqual([])
  expect([...queries].filter((query) => inMemory(query).length > 1).length).toBeGreaterThan(100)
})

test.skipIf(noDatabase)('a hostile query finds nothing and harms nothing', async () => {
  const hostile = ["' or 1=1 --", "'; drop table products; --", '%', '_', '\\', '\u0000', '$1', '${wanted}', 'x'.repeat(100_000)]
  for (const query of hostile) expect(await found(query), query.slice(0, 20)).toEqual([])
  expect(await found(`non la ${'z'.repeat(100_000)}`)).toEqual(await found(`non la ${'z'.repeat(longestQuery - 7)}`))
  expect(await found('non la')).toEqual(['non-la-co-dan-tay'])
})

test.skipIf(noDatabase)('only active products of active shops are found, and only in the sandbox asked for', async () => {
  const { db } = database
  expect(await found('ca phe', '00000000-0000-4000-8000-0000000000aa')).toEqual([])
  await db.execute(sql`update products set status = 'hidden' where sandbox_id = ${templateId} and slug = 'phin-ca-phe-inox-kem-ly-thuy-tinh'`)
  expect(await found('ca phe')).toEqual(['ca-phe-robusta-rang-moc-500-g'])
  await db.execute(sql`update shops set status = 'suspended' where sandbox_id = ${templateId} and slug = 'vuon-cao-nguyen'`)
  expect(await found('ca phe')).toEqual([])
})

test.skipIf(noDatabase)('a migration over rows that were already there leaves them unfolded until the template is written again', async () => {
  const { db } = database
  await db.execute(sql`update products set title_folded = '' where sandbox_id = ${templateId}`)
  expect(await found('non la')).toEqual([])
  await writeTemplate(database.url)
  expect(await found('non la')).toEqual(['non-la-co-dan-tay'])
  const unfolded = await db.execute(sql`select count(*)::int as rows from products where title_folded = ''`)
  expect(unfolded.rows).toEqual([{ rows: 0 }])
})
