import { expect, test } from 'vitest'
import { licenceUrl, photos } from '../../../seed/photos.mjs'
import { products } from '../../../seed/products.mjs'
import { template } from '../../../seed/template.mjs'
import { ccBy, cover, photo } from './photos'

test('every photograph the seed names is in the library', () => {
  expect(products.map((product) => product.photo).filter((name) => !photo(name))).toEqual([])
})

test('every category of the template has a cover photograph', () => {
  expect(template.categories.map((category) => category.slug).filter((slug) => !cover(slug))).toEqual([])
})

test('every photograph under CC BY is credited in the footer with its author, licence and source', () => {
  const needCredit = photos.filter((credit) => credit.licence.startsWith('CC BY'))
  expect(ccBy.map((credit) => credit.photo)).toEqual(needCredit.map((credit) => credit.photo))
  for (const credit of ccBy) {
    const row = needCredit.find((candidate) => candidate.photo === credit.photo)
    expect(row, credit.photo).toMatchObject({ author: credit.author, licence: credit.licence, source: credit.source })
    expect(licenceUrl(credit.licence)).toBe(credit.licenceUrl)
  }
})

test('a photograph a seller uploaded is shown from the route that serves it, as one file with no second size, and anything else names no file', () => {
  expect(photo('3f2b8c1e-5a47-4d09-9b6e-0c1d2e3f4a5b')).toEqual({ src: '/api/media/3f2b8c1e-5a47-4d09-9b6e-0c1d2e3f4a5b' })
  for (const other of ['', 'khong-co', '../non-la', 'https://evil.example/x.png', '3F2B8C1E-5A47-4D09-9B6E-0C1D2E3F4A5B', '3f2b8c1e-5a47-4d09-9b6e-0c1d2e3f4a5b/../x', ' 3f2b8c1e-5a47-4d09-9b6e-0c1d2e3f4a5b'])
    expect(photo(other), other).toBeUndefined()
})
