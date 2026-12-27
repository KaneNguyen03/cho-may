import sharp from 'sharp'
import { expect, test } from 'vitest'
import { build, cases, named } from '../../../evals/golden/uploads/make.mjs'
import { asWebp, bounds, examine, kindOf } from './image'

type Case = { name: string; claims: { name: string; type: string }; made: unknown; expect: string | { width: number; height: number }; refusedWhile?: string }

const golden: Case[] = cases
const refusedOnes = golden.filter((each) => typeof each.expect === 'string')
const storedOnes = golden.filter((each) => typeof each.expect !== 'string')

function chunksOf(webp: Buffer) {
  const found: { type: string; flags: number }[] = []
  for (let at = 12; at + 8 <= webp.length; at += 8 + webp.readUInt32LE(at + 4) + (webp.readUInt32LE(at + 4) & 1))
    found.push({ type: webp.toString('latin1', at, at + 4), flags: webp[at + 8] })
  return found
}

test('the golden set holds every kind of file design §7.1 and the task name, and some that must be stored', () => {
  expect(new Set(refusedOnes.map((each) => each.expect))).toEqual(new Set(['empty', 'large', 'type', 'script', 'extra', 'frames', 'broken', 'dimensions']))
  expect([refusedOnes.length, storedOnes.length]).toEqual([25, 13])
  expect(new Set(golden.map((each) => each.name)).size).toBe(golden.length)
})

test.each(refusedOnes.map((each) => [each.name, each.expect, each] as const))('%s is refused as "%s"', async (_, refusal, each) => {
  const bytes = await build(each)
  if (each.refusedWhile === 'decoding') {
    expect(await examine(bytes)).toBeUndefined()
    expect(await asWebp(bytes)).toEqual({ refused: refusal })
  } else expect(await examine(bytes)).toBe(refusal)
})

test.each(storedOnes.map((each) => [each.name, each] as const))('%s is stored as one WebP of the size the set gives, with nothing of the file it came from', async (_, each) => {
  const bytes = await build(each)
  expect(await examine(bytes)).toBeUndefined()
  const stored = await asWebp(bytes)
  if ('refused' in stored) throw new Error(`refused as ${stored.refused}`)
  expect({ width: stored.width, height: stored.height }).toEqual(each.expect)
  expect(kindOf(stored.bytes)).toBe('webp')
  expect(stored.bytes.length).toBeLessThanOrEqual(bounds.stored)
  expect(Math.max(stored.width, stored.height)).toBeLessThanOrEqual(bounds.widest)
  const { exif, icc, iptc, xmp, orientation, pages } = await sharp(stored.bytes).metadata()
  expect({ exif, icc, iptc, xmp, orientation, pages }).toEqual({})
  for (const chunk of chunksOf(stored.bytes)) {
    expect(['VP8 ', 'VP8L', 'VP8X', 'ALPH']).toContain(chunk.type)
    if (chunk.type === 'VP8X') expect(chunk.flags & 0b0010_1110).toBe(0)
  }
  expect(stored.bytes.includes(bytes.subarray(0, 64))).toBe(false)
  expect(await examine(stored.bytes)).toBeUndefined()
})

test('the file with a location really carries one, and the picture stored from it carries no EXIF at all', async () => {
  const bytes = await named('jpeg-with-a-location')
  const before = await sharp(bytes).metadata()
  expect(before.exif?.includes(Buffer.from('N\0')) && before.exif.includes(Buffer.from('E\0'))).toBe(true)
  const stored = await asWebp(bytes)
  expect('bytes' in stored && stored.bytes.includes('EXIF')).toBe(false)
  expect('bytes' in stored && (await sharp(stored.bytes).metadata()).exif).toBeUndefined()
})

test('the file in four inks and the file with a colour profile are what they are called, the two unfolding files hold what they claim, and none of it reaches what is stored', async () => {
  const [inks, profiled] = [await named('jpeg-in-four-inks'), await named('jpeg-with-a-colour-profile')]
  expect([(await sharp(inks).metadata()).space, Boolean((await sharp(profiled).metadata()).icc)]).toEqual(['cmyk', true])
  for (const bytes of [inks, profiled]) {
    const stored = await asWebp(bytes)
    const kept = 'bytes' in stored ? await sharp(stored.bytes).metadata() : undefined
    expect([kept?.space, kept?.icc, kept?.channels]).toEqual(['srgb', undefined, 3])
  }
  for (const name of ['png-with-a-comment-that-unfolds-large', 'png-with-a-profile-that-unfolds-large']) {
    const bytes = await named(name)
    const before = process.memoryUsage().rss
    const began = Date.now()
    expect(await examine(bytes)).toBeUndefined()
    expect(await asWebp(bytes)).toMatchObject({ width: 64, height: 64 })
    expect([bytes.length < 200_000, Date.now() - began < 5_000, process.memoryUsage().rss - before < 60 * 1024 * 1024], name).toEqual([true, true, true])
  }
})

test('a file is known by its first bytes alone: the three formats, and nothing for anything else', () => {
  expect(kindOf(Buffer.from('ffd8ffe0', 'hex'))).toBe('jpeg')
  expect(kindOf(Buffer.from('89504e470d0a1a0a', 'hex'))).toBe('png')
  expect(kindOf(Buffer.from('RIFF\0\0\0\0WEBP', 'latin1'))).toBe('webp')
  for (const other of ['', 'ff', 'ffd8', 'RIFF\0\0\0\0WAVE', 'GIF89a', '<svg', '\x89PNG', 'II*\0', '\0\0\0\x18ftypheic'])
    expect(kindOf(Buffer.from(other, 'latin1')), other).toBeUndefined()
})

test('the bounds are the ones the design and the platform give: under the 4,5 MB of a request, at most 1.200 px stored', () => {
  expect(bounds).toEqual({ bytes: 3_145_728, side: 2_400, widest: 1_200, seconds: 5, stored: 512_000 })
  expect(bounds.bytes).toBeLessThan(4_500_000)
})

test('a decode that outlasts its time bound is stopped at the bound and refused as "slow": 3.600 million pixels, let in by a pixel bound raised for this test alone, against one second', { timeout: 120_000 }, async () => {
  const before = { ...bounds }
  const huge = await build({ made: { blankPng: { width: 60_000, height: 60_000 } } })
  Object.assign(bounds, { side: 60_000, seconds: 1 })
  try {
    const began = Date.now()
    expect(await asWebp(huge)).toEqual({ refused: 'slow' })
    expect(Date.now() - began, 'stopped near the bound, long before the decode would have ended').toBeLessThan(2_500)
    Object.assign(bounds, before)
    expect(await examine(huge), 'and with the bounds as they are, its header alone refuses it').toBe('dimensions')
  } finally {
    Object.assign(bounds, before)
  }
})
