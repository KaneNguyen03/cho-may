import { existsSync, readFileSync } from 'node:fs'
import { expect, test } from 'vitest'
import { products } from '../../../seed/products.mjs'
import { template } from '../../../seed/template.mjs'
import { ccBy, cover, photo } from './photos'

const looks = new URL('../../../design/looks/', import.meta.url)

const credited = readFileSync(new URL('CREDITS.md', looks), 'utf8')
  .split('\n')
  .map((row) => row.split('|').map((cell) => cell.trim()))
  .filter((cells) => /^`img\/.+`$/.test(cells[1] ?? ''))
  .map(([, file, , author, licence, source]) => ({ file: file.slice(5, -1), author, licence, source }))

test('every photograph the seed names is in the library, and is a file of the look study', () => {
  expect(products.map((product) => product.photo).filter((file) => !photo(file))).toEqual([])
  expect(products.map((product) => product.photo).filter((file) => !existsSync(new URL(`img/${file}`, looks)))).toEqual([])
})

test('every category of the template has a cover photograph', () => {
  expect(template.categories.map((category) => category.slug).filter((slug) => !cover(slug))).toEqual([])
})

test('every photograph under CC BY that the home page can show is credited with its author, licence and source', () => {
  expect(credited).toHaveLength(19)
  const served = new Set(products.map((product) => product.photo))
  const needCredit = credited.filter((row) => served.has(row.file) && !row.licence.includes('CC0'))
  expect(needCredit.map((row) => row.file).sort()).toEqual(ccBy.map((credit) => credit.photo).sort())
  for (const credit of ccBy) {
    const row = needCredit.find((candidate) => candidate.file === credit.photo)
    expect(row?.licence, credit.photo).toContain(`[${credit.licence}](${credit.licenceUrl.replace(/\/$/, '')})`)
    expect(row?.source, credit.photo).toContain(`(${credit.source})`)
    for (const name of credit.author.split(', ')) expect(row?.author, credit.photo).toContain(name)
  }
})
