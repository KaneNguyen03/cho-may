import { expect, test } from 'vitest'
import { check, creditRows } from './credits.mjs'

const cc0 = '[CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/)'
const row = (photo, licence = cc0) => `| \`${photo}\` | A hat | Someone | ${licence} | [Commons](https://commons.wikimedia.org/wiki/File:Hat.jpg) |`
const table = (...rows) => ['| Photo | Shows | Author | Licence | Source |', '|---|---|---|---|---|', ...rows].join('\n')
const both = (photo) => [`public/catalog/${photo}-400.webp`, `public/catalog/${photo}-800.webp`]

test('reads one row per photo, and no row of another table', () => {
  const markdown = `${table(row('non-la'))}\n\n| \`public/hero-cho.jpg\` | Stall | Someone | ${cc0} | x |\n| Fraunces | x | y |`
  expect(creditRows(markdown)).toEqual([
    expect.objectContaining({ photo: 'non-la', author: 'Someone', licence: cc0 }),
  ])
})

test('passes when every photo has both sizes and one row, and every row a photo', () => {
  expect(check([...both('non-la'), ...both('am-tra'), 'src/x.ts'], table(row('non-la'), row('am-tra', '[CC BY 3.0](https://creativecommons.org/licenses/by/3.0/)')))).toEqual([])
})

test('refuses a photo with no credit row', () => {
  expect(check([...both('non-la'), ...both('gio')], table(row('non-la')))).toEqual([
    'public/catalog/gio-*.webp has no credit row in docs/credits.md',
  ])
})

test('refuses a credit row with no photo', () => {
  expect(check(both('non-la'), table(row('non-la'), row('gio')))).toEqual([
    'docs/credits.md credits gio, and public/catalog/ has no file of it',
  ])
})

test('refuses a photo cut to one size only, and a file of another name', () => {
  expect(check(['public/catalog/non-la-400.webp', 'public/catalog/non-la.jpg'], table(row('non-la')))).toEqual([
    'public/catalog/non-la.jpg is not named <photo>-400.webp or <photo>-800.webp',
    'public/catalog/non-la-800.webp is missing',
  ])
})

test.each([
  '[CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/)',
  '[CC BY-NC 2.0](https://creativecommons.org/licenses/by-nc/2.0/)',
  'CC0 1.0',
  '',
  '[CC BY 4.0](https://creativecommons.org/licenses/by-nc/4.0/)',
  '[CC0 1.0](https://creativecommons.org/licenses/by/4.0/)',
])('refuses the licence %j', (licence) => {
  expect(check(both('non-la'), table(row('non-la', licence)))).toEqual([
    'docs/credits.md: non-la is not under CC0 1.0, public domain or CC BY',
  ])
})

test('refuses a row without its author, and a photo credited twice', () => {
  const markdown = table(row('non-la'), row('non-la').replace('Someone', ''))
  expect(check(both('non-la'), markdown)).toEqual([
    'docs/credits.md: non-la lacks what it shows, its author or its source',
    'docs/credits.md credits a photo twice',
  ])
})
