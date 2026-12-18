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
]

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
