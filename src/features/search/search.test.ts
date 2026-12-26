import { expect, test } from 'vitest'
import golden from '../../../evals/golden/search.json'
import { longestQuery } from '../../domain/text'
import { seededCatalog } from '../catalog/testing'
import { matching, parseSearch } from './search'

const { products } = seededCatalog
const found = (query: string) => matching(products, query).map((product) => product.slug)

test.each(golden)('the golden query $query finds what it must, first', ({ query, first, only }) => {
  expect(found(query).slice(0, first.length)).toEqual(first)
  if (only) expect(found(query)).toHaveLength(first.length)
})

test('the golden set asks with diacritics, without them, with a typo and in English', () => {
  const queries = golden.map(({ query }) => query)
  expect(queries).toEqual(expect.arrayContaining(['Cà phê', 'ca phe', 'ca fe', 'coffee']))
  expect(golden.filter(({ first }) => first.length > 0).length).toBeGreaterThanOrEqual(15)
})

test('among equally close titles the best seller comes first, then the newest', () => {
  const lanterns = matching(products, 'đèn')
  expect(lanterns.length).toBeGreaterThan(2)
  expect(lanterns.map((product) => product.soldCount)).toEqual(lanterns.map((product) => product.soldCount).toSorted((a, b) => b - a))
  const unsold = lanterns.filter((product) => product.soldCount === 0)
  expect(unsold).toEqual(products.filter((product) => unsold.includes(product)))
})

test('the query is read from the address as typed, tidied and cut to its longest length', () => {
  expect(parseSearch({ q: '  Cà   phê\n' })).toBe('Cà phê')
  expect(parseSearch({ q: 'x'.repeat(5000) })).toBe('x'.repeat(longestQuery))
  expect(parseSearch({ q: `${'x'.repeat(longestQuery - 1)} y` })).toBe('x'.repeat(longestQuery - 1))
  expect(Array.from(parseSearch({ q: '🍵'.repeat(200) }))).toHaveLength(longestQuery)
  expect(parseSearch({ q: '<b>"gốm"</b>' })).toBe('<b>"gốm"</b>')
  expect(parseSearch({ q: 'gốm\u0000\u202e\u200b men\ud83d' })).toBe('gốm men')
  expect(parseSearch({ q: '\u0000\u202e\u0007' })).toBe('')
})

test.each([undefined, null, 'q=gom', 7, [], {}, { q: ['gom', 'non'] }, { q: 7 }, { q: null }, { q: { $ne: '' } }, { Q: 'gom' }])(
  'the address %j carries no query',
  (asked) => {
    expect(parseSearch(asked)).toBe('')
  },
)

test('a query cut at its longest length still finds what its start names', () => {
  expect(found(`ca phe ${'z'.repeat(5000)}`)).toEqual(found(`ca phe ${'z'.repeat(longestQuery - 7)}`))
  expect(found(parseSearch({ q: `non la ${' '.repeat(5000)} zzzz` }))).toEqual(found('non la zzzz'))
})
