import { expect, test } from 'vitest'
import { isLocale, pickLocale } from './locales'

test.each([
  ['vi-VN,vi;q=0.9,en-US;q=0.8,en;q=0.7', 'vi'],
  ['en-US,en;q=0.9', 'en'],
  ['EN-gb', 'en'],
  ['fr-FR,fr;q=0.9,en;q=0.5,vi;q=0.4', 'en'],
  ['en;q=0.4, vi;q=0.8', 'vi'],
  ['en;q=0,fr', 'vi'],
  ['en;q=abc', 'vi'],
  ['*', 'vi'],
  ['', 'vi'],
  [null, 'vi'],
])('Accept-Language %j sends the visitor to /%s', (header, locale) => {
  expect(pickLocale(header)).toBe(locale)
})

test('only the two languages of the site are locales', () => {
  expect(['vi', 'en', 'fr', 'VI', ''].map(isLocale)).toEqual([true, true, false, false, false])
})
