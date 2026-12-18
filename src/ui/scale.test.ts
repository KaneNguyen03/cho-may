import { readdirSync, readFileSync } from 'node:fs'
import { expect, test } from 'vitest'

const folder = new URL('./', import.meta.url)
const classes = readdirSync(folder)
  .filter((file) => file.endsWith('.tsx') && !file.includes('.test.'))
  .flatMap((file) =>
    readFileSync(new URL(file, folder), 'utf8')
      .split(/[\s'"`{}]+/)
      .map((word) => ({ file, word })),
  )

const found = (pattern: RegExp) => classes.filter(({ word }) => pattern.test(word)).map(({ file, word }) => `${file}: ${word}`)

test('the components are read: this test sees their classes', () => {
  expect(found(/^motion-safe:transition-colors$/).length).toBeGreaterThan(3)
  expect(found(/^rounded-(sm|md|full)$/).length).toBeGreaterThan(10)
})

test('every transition in src/ui waits for prefers-reduced-motion: no-preference (design §8.4)', () => {
  const moving = found(/(^|:)(transition|animate|duration|delay|ease)(-|$)/)
  expect(moving.filter((use) => !use.includes('motion-safe:'))).toEqual([])
})

test('no size, line height, corner, shadow or colour in src/ui is written by hand, off the tokens (design §8.2 to §8.4)', () => {
  expect(found(/(^|:)(text|leading|rounded(-[a-z]{1,2})?|shadow|inset-shadow|drop-shadow)-\[/)).toEqual([])
  expect(found(/\[#|rgb\(|hsl\(|oklch\(/)).toEqual([])
})
