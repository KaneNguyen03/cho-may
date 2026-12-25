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
