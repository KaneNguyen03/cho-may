import { expect, test } from 'vitest'
import { check, limitBytes } from './image-budget.mjs'

const config = "const nextConfig = {\n  images: { unoptimized: true },\n}"
const photo = (file, changes = {}) => ({ file, bytes: 40_000, format: 'webp', width: 400, height: 400, ...changes })

test('passes square WebP files under the limit, with the optimiser off', () => {
  expect(check([photo('public/catalog/a-400.webp'), photo('public/catalog/a-800.webp', { width: 800, height: 800 })], config)).toEqual([])
})

test('refuses a file over the limit', () => {
  expect(check([photo('public/catalog/a-800.webp', { bytes: limitBytes + 1, width: 800, height: 800 })], config)).toEqual([
    `public/catalog/a-800.webp is ${limitBytes + 1} bytes, over the limit of 120000`,
  ])
})

test('refuses a file that is not WebP, or not the square its name says', () => {
  expect(check([photo('public/catalog/a-400.webp', { format: 'jpeg', width: 600 })], config)).toEqual([
    'public/catalog/a-400.webp is jpeg, not WebP',
    'public/catalog/a-400.webp is 600 × 400, not the 400 px square its name says',
  ])
})

test.each([
  "const nextConfig = {\n  images: { unoptimized: false },\n}",
  'const nextConfig = {}',
  "const nextConfig = {\n  images: { formats: ['image/webp'] },\n}",
])('refuses a configuration that switches the optimiser on: %j', (nextConfig) => {
  expect(check([], nextConfig)).toEqual([
    'next.config.ts does not set images: { unoptimized: true }, so the image optimiser is on',
  ])
})
