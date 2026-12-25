import { existsSync, readFileSync } from 'node:fs'
import { expect, test } from 'vitest'
import { listed } from './list.mjs'

const manifest = readFileSync(new URL('../../package.json', import.meta.url), 'utf8')

test('a pull request can add a guard to the list, and cannot take one off it', () => {
  const base = JSON.stringify({ guards: ['pr-title', 'secrets'] })
  expect(listed(base, JSON.stringify({ guards: ['pr-title', 'credits'] }))).toEqual(['pr-title', 'secrets', 'credits'])
  expect(listed(base, JSON.stringify({}))).toEqual(['pr-title', 'secrets'])
})

test('reads the list of the pull request alone when the base has none', () => {
  expect(listed(null, JSON.stringify({ guards: ['brand'] }))).toEqual(['brand'])
})

test('refuses a name that is not a plain guard name', () => {
  expect(() => listed(JSON.stringify({ guards: ['brand; curl example.com'] }))).toThrow('is not the name of a guard')
})

test.each(listed(manifest))('the listed guard %s has its script and its self-test', (guard) => {
  expect(existsSync(new URL(`./${guard}.mjs`, import.meta.url))).toBe(true)
  expect(existsSync(new URL(`./${guard}.test.mjs`, import.meta.url))).toBe(true)
})

test('package.json lists the seven guards of plan PR 2, the migrations guard of plan PR 3 and the two of plan PR 7', () => {
  expect(listed(manifest)).toEqual([
    'pr-title',
    'plan-scope',
    'no-comments',
    'secrets',
    'brand',
    'deps',
    'doc-links',
    'migrations',
    'credits',
    'image-budget',
  ])
})
