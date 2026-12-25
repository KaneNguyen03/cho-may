import sharp from 'sharp'
import { expect, test } from 'vitest'
import { cut, maxBytes, sides, square } from './cut.mjs'

const noise = (width, height) =>
  sharp({ create: { width, height, channels: 3, background: '#808080', noise: { type: 'gaussian', mean: 128, sigma: 15 } } })
    .jpeg()
    .toBuffer()

test('cuts a photograph to 800 and 400 px WebP squares, lowering the quality until each is under the limit', async () => {
  const files = await cut(await noise(1500, 1000))
  for (const side of sides) {
    const { format, width, height } = await sharp(files[side]).metadata()
    expect({ format, width, height }).toEqual({ format: 'webp', width: side, height: side })
    expect(files[side].length).toBeLessThanOrEqual(maxBytes)
  }
})

test('takes the square a photo names, as parts of its width, height and shorter side', async () => {
  const left = await sharp({ create: { width: 300, height: 200, channels: 3, background: '#000' } })
    .composite([{ input: { create: { width: 100, height: 200, channels: 3, background: '#fff' } }, left: 200, top: 0 }])
    .png()
    .toBuffer()
  const dark = await sharp(await square(left, { left: 0, top: 0, side: 1 })).stats()
  const light = await sharp(await square(left, { left: 0.7, top: 0.2, side: 0.45 })).stats()
  expect(dark.channels[0].mean).toBe(0)
  expect(light.channels[0].mean).toBe(255)
})

test('drops the metadata of the photograph it was given', async () => {
  const tagged = await sharp(await noise(900, 900)).withExif({ IFD0: { Artist: 'someone' } }).jpeg().toBuffer()
  const { exif } = await sharp((await cut(tagged))[400]).metadata()
  expect(exif).toBeUndefined()
})
