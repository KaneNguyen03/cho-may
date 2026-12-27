import { readFileSync } from 'node:fs'
import { expect, test } from 'vitest'
import { adminActionsPerSandbox, cartLines, categoriesPerSandbox, checkoutsPerSandbox, vouchersPerSandbox } from '../server/data/limits'
import { fill } from './fill'
import { locales } from './locales'

const read = (locale: string) => JSON.parse(readFileSync(new URL(`./${locale}.json`, import.meta.url), 'utf8'))

function entries(value: unknown, path = ''): [string, unknown][] {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return [[path, value]]
  return Object.entries(value).flatMap(([key, inner]) => entries(inner, path ? `${path}.${key}` : key))
}

const placeholders = (text: unknown) => [...String(text).matchAll(/\{(\w+)\}/g)].map(([, name]) => name).sort()

const [first, ...others] = locales.map((locale) => ({ locale, entries: new Map(entries(read(locale))) }))

test.each(others)('$locale has exactly the keys of the first dictionary', ({ entries: other }) => {
  expect([...other.keys()].sort()).toEqual([...first.entries.keys()].sort())
})

test.each(others)('$locale fills in the same placeholders as the first dictionary', ({ entries: other }) => {
  for (const [key, text] of first.entries) expect(placeholders(other.get(key)), key).toEqual(placeholders(text))
})

test.each([first, ...others])('every entry of $locale is a string with words in it', ({ entries: all }) => {
  for (const [key, text] of all) expect(typeof text === 'string' && text.trim() !== '', key).toBe(true)
})

test('fill puts each value in its place and leaves an unknown placeholder as it is', () => {
  expect(fill('Còn {count} suất', { count: 18 })).toBe('Còn 18 suất')
  expect(fill('{a} và {b}', { a: 'một' })).toBe('một và {b}')
})

test.each([first, ...others])('$locale tells a visitor the bounds of a sandbox as the limits hold them, not as a number typed twice', ({ entries: all }) => {
  expect(all.get('checkout.said.spent')).toContain(` ${checkoutsPerSandbox} `)
  expect(all.get('admin.said.spent')).toContain(` ${adminActionsPerSandbox} `)
  for (const told of ['refused.lines', 'checkout.said.lines']) expect(all.get(told), told).toContain(` ${cartLines} `)
  for (const told of ['admin.categories.full', 'admin.categories.said.full']) expect(all.get(told), told).toContain(` ${categoriesPerSandbox} `)
  for (const told of ['admin.vouchers.full', 'admin.vouchers.said.full']) expect(all.get(told), told).toContain(` ${vouchersPerSandbox} `)
})
