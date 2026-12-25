import { readFileSync } from 'node:fs'
import { expect, test } from 'vitest'
import { creditRows } from '../scripts/guards/credits.mjs'
import { hero, licenceUrl, photos } from './photos.mjs'

const credits: { photo: string; author: string; licence: string; source: string }[] = creditRows(readFileSync(new URL('../docs/credits.md', import.meta.url), 'utf8'))

test('names every photograph once, with a licence the site may use and a page on Wikimedia Commons', () => {
  expect(new Set(photos.map((credit) => credit.photo)).size).toBe(photos.length)
  for (const credit of [hero, ...photos]) {
    expect(licenceUrl(credit.licence), credit.source).toMatch(/^https:\/\/creativecommons\.org\//)
    expect(credit.source).toMatch(/^https:\/\/commons\.wikimedia\.org\/wiki\/File:/)
    expect(credit.author.trim()).not.toBe('')
  }
})

test('docs/credits.md says what the manifest says about each photograph', () => {
  expect(credits.map((row) => row.photo).sort()).toEqual(photos.map((credit) => credit.photo).sort())
  for (const credit of photos) {
    const row = credits.find((candidate) => candidate.photo === credit.photo)
    expect(row?.author, credit.photo).toBe(credit.author)
    expect(row?.licence, credit.photo).toBe(`[${credit.licence}](${licenceUrl(credit.licence)})`)
    expect(row?.source, credit.photo).toBe(`[Commons](${credit.source})`)
  }
})

test('takes a square from inside the photograph when it names one', () => {
  for (const { photo, crop } of photos.filter((credit) => 'crop' in credit && credit.crop)) {
    const { left, top, side } = crop as { left: number; top: number; side: number }
    expect([left, top, side].every((part) => part >= 0 && part <= 1), photo).toBe(true)
    expect(side, photo).toBeGreaterThan(0)
  }
})
