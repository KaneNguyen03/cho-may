import { readFileSync } from 'node:fs'
import { expect, test } from 'vitest'

const css = readFileSync(new URL('./globals.css', import.meta.url), 'utf8')

const tokens = Object.fromEntries(
  [...css.matchAll(/--color-([a-z-]+):\s*(#[0-9a-f]{6});/g)].map(([, name, hex]) => [name, hex]),
)

const textPairs = [
  ['ink', 'paper'],
  ['muted', 'paper'],
  ['muted', 'card'],
  ['muted', 'wash'],
  ['pine', 'paper'],
  ['on-pine', 'pine'],
  ['ink', 'ochre'],
  ['brick', 'paper'],
  ['card', 'brick'],
  ['ink', 'card'],
  ['ink', 'wash'],
  ['pine', 'card'],
  ['brick', 'card'],
  ['on-pine', 'ink'],
  ['card', 'ink'],
]

const remToPx = (prefix: string) =>
  [...css.matchAll(new RegExp(`--${prefix}-[a-z0-9]+: ([\\d.]+)rem;`, 'g'))].map(([, rem]) => Number(rem) * 16)

function luminance(hex: string) {
  const [r, g, b] = [1, 3, 5].map((start) => {
    const channel = parseInt(hex.slice(start, start + 2), 16) / 255
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

function contrast(text: string, background: string) {
  const [lighter, darker] = [luminance(text), luminance(background)].sort((a, b) => b - a)
  return (lighter + 0.05) / (darker + 0.05)
}

test('globals.css defines the ten colour tokens of design §8.2', () => {
  expect(Object.keys(tokens).sort()).toEqual([
    'brick',
    'card',
    'ink',
    'line',
    'muted',
    'ochre',
    'on-pine',
    'paper',
    'pine',
    'wash',
  ])
})

test.each(textPairs)('%s on %s has a contrast of at least 4.5:1', (text, background) => {
  expect(contrast(tokens[text], tokens[background])).toBeGreaterThanOrEqual(4.5)
})

test('the ochre focus ring has a contrast of at least 3:1 on pine', () => {
  expect(contrast(tokens.ochre, tokens.pine)).toBeGreaterThanOrEqual(3)
})

test('globals.css defines the ten type sizes and two line heights of design §8.3', () => {
  expect(remToPx('text')).toEqual([12, 13, 15, 16, 17, 20, 24, 30, 40, 68])
  expect(css).toMatch(/--leading-display: 1\.1;/)
  expect(css).toMatch(/--leading-body: 1\.6;/)
})

test('globals.css keeps the shapes of design §8.4: two corners, 48 px controls, no shadows', () => {
  expect(remToPx('radius')).toEqual([4, 6])
  expect(remToPx('spacing')).toEqual([48])
  expect(css).toMatch(/--shadow-\*: initial;/)
})

test('globals.css gives every control a 44 px tap target and a 3 px focus ring', () => {
  expect(css).toMatch(/@utility tap \{\s*min-width: 2\.75rem;\s*min-height: 2\.75rem;/)
  expect(css).toMatch(/:focus-visible \{\s*outline: 3px solid var\(--color-pine\);/)
})

test('globals.css turns the focus ring ochre on everything that sits on pine', () => {
  expect(css).toMatch(/\n  \.bg-pine :focus-visible \{\s*outline-color: var\(--color-ochre\);\s*\}/)
})
