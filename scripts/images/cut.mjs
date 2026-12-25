import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import sharp from 'sharp'
import { photos } from '../../seed/photos.mjs'
import { limitBytes as maxBytes } from '../guards/image-budget.mjs'

export { maxBytes }
export const sides = [800, 400]
const qualities = [82, 76, 70, 64, 58, 52, 46]
const catalog = new URL('../../public/catalog/', import.meta.url)

export async function square(input, crop) {
  const upright = await sharp(input).rotate().toBuffer()
  const { width, height } = await sharp(upright).metadata()
  if (!crop) return sharp(upright).resize(Math.min(width, height), Math.min(width, height), { position: 'attention' }).toBuffer()
  const side = Math.round(crop.side * Math.min(width, height))
  const left = Math.min(Math.round(crop.left * width), width - side)
  const top = Math.min(Math.round(crop.top * height), height - side)
  return sharp(upright).extract({ left, top, width: side, height: side }).toBuffer()
}

export async function cut(input, crop) {
  const base = await square(input, crop)
  const files = {}
  for (const side of sides) {
    for (const quality of qualities) {
      files[side] = await sharp(base).resize(side, side).webp({ quality, effort: 6 }).toBuffer()
      if (files[side].length <= maxBytes) break
    }
    if (files[side].length > maxBytes) throw new Error(`no quality brings the ${side} px cut under ${maxBytes} bytes`)
  }
  return files
}

async function download(source) {
  const file = source.slice(source.indexOf('File:') + 5)
  const response = await fetch(`https://commons.wikimedia.org/wiki/Special:FilePath/${file}?width=1920`, {
    headers: { 'User-Agent': 'photo-fetch/1.0' },
  })
  if (!response.ok) throw new Error(`${response.status} for ${source}`)
  return Buffer.from(await response.arrayBuffer())
}

if (import.meta.main) {
  const named = process.argv.slice(2)
  const due = photos.filter(({ photo }) =>
    named.length ? named.includes(photo) : sides.some((side) => !existsSync(new URL(`${photo}-${side}.webp`, catalog))),
  )
  mkdirSync(catalog, { recursive: true })
  for (const { photo, source, crop } of due) {
    const files = await cut(await download(source), crop)
    for (const side of sides) writeFileSync(new URL(`${photo}-${side}.webp`, catalog), files[side])
    console.log(`${photo}: ${sides.map((side) => `${side} px ${files[side].length} bytes`).join(', ')}`)
    await new Promise((wait) => setTimeout(wait, 5000))
  }
}
