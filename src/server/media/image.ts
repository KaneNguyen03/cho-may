export type Kind = 'jpeg' | 'png' | 'webp'
export type FileRefusal = 'empty' | 'large' | 'type' | 'script' | 'frames' | 'extra' | 'broken' | 'dimensions' | 'slow'

/**
 * What a file may be and what is kept of it. `bytes` stays under the 4.5 MB a Vercel function accepts in a request, so the refusal is this site's own:
 * https://vercel.com/docs/functions/limitations#request-body-size
 */
export const bounds = { bytes: 3 * 1024 * 1024, side: 2_400, widest: 1_200, seconds: 5, stored: 500 * 1024 }

const markup = /<script|<iframe|<html|<!doctype|javascript:/i
const decoder = async () => (await import('sharp')).default
const text = (bytes: Buffer, from: number, length: number) => bytes.toString('latin1', from, from + length)

/** What the file is, read from its first bytes and from nothing else: never its name, never the type a request declares. */
export function kindOf(bytes: Buffer): Kind | undefined {
  if (bytes.length >= 3 && bytes.readUIntBE(0, 3) === 0xffd8ff) return 'jpeg'
  if (text(bytes, 0, 8) === '\x89PNG\r\n\x1a\n') return 'png'
  if (text(bytes, 0, 4) === 'RIFF' && text(bytes, 8, 4) === 'WEBP') return 'webp'
}

function pngEnds(bytes: Buffer): FileRefusal | undefined {
  let at = 8
  for (let chunks = 0; chunks < 4_096 && at + 12 <= bytes.length; chunks++) {
    const type = text(bytes, at + 4, 4)
    if (type === 'acTL' || type === 'fcTL' || type === 'fdAT') return 'frames'
    at += 12 + bytes.readUInt32BE(at)
    if (type === 'IEND') return at === bytes.length ? undefined : at < bytes.length ? 'extra' : 'broken'
  }
  return 'broken'
}

function jpegEnds(bytes: Buffer): FileRefusal | undefined {
  const noSegment = (marker: number) => marker <= 0x01 || marker === 0xff || (marker >= 0xd0 && marker <= 0xd8)
  let at = 2
  while (at + 2 <= bytes.length) {
    const marker = bytes[at + 1]
    if (bytes[at] !== 0xff || noSegment(marker)) return 'broken'
    if (marker === 0xd9) return at + 2 === bytes.length ? undefined : 'extra'
    if (at + 4 > bytes.length) return 'broken'
    if (marker === 0xe2 && text(bytes, at + 4, 4) === 'MPF\0') return 'frames'
    at += 2 + bytes.readUInt16BE(at + 2)
    if (marker !== 0xda) continue
    while (at + 1 < bytes.length && (bytes[at] !== 0xff || bytes[at + 1] === 0x00 || bytes[at + 1] === 0xff || (bytes[at + 1] >= 0xd0 && bytes[at + 1] <= 0xd7))) at++
  }
  return 'broken'
}

function webpEnds(bytes: Buffer): FileRefusal | undefined {
  if (bytes.length < 20) return 'broken'
  const end = bytes.readUInt32LE(4) + 8
  if (end !== bytes.length) return end < bytes.length ? 'extra' : 'broken'
  let at = 12
  while (at + 8 <= end) {
    const type = text(bytes, at, 4)
    if (type === 'ANIM' || type === 'ANMF' || (type === 'VP8X' && (bytes[at + 8] & 0x02) !== 0)) return 'frames'
    const size = bytes.readUInt32LE(at + 4)
    at += 8 + size + (size & 1)
  }
  return at === end ? undefined : 'broken'
}

const ends = { jpeg: jpegEnds, png: pngEnds, webp: webpEnds }

/**
 * Why a file is refused, or nothing. Every check here is cheap and none decodes a pixel: the size, the three formats by their first bytes,
 * the text of a script anywhere in the file, one picture that ends where its format says it ends (no second frame, nothing after it),
 * and the width and height its header claims.
 */
export async function examine(bytes: Buffer): Promise<FileRefusal | undefined> {
  if (bytes.length === 0) return 'empty'
  if (bytes.length > bounds.bytes) return 'large'
  const kind = kindOf(bytes)
  if (!kind) return 'type'
  if (markup.test(bytes.toString('latin1'))) return 'script'
  const unfit = ends[kind](bytes)
  if (unfit) return unfit
  const sharp = await decoder()
  try {
    const { format, width = 0, height = 0, pages = 1 } = await sharp(bytes, { limitInputPixels: false }).metadata()
    if (format !== kind) return 'broken'
    if (pages > 1) return 'frames'
    return width >= 1 && height >= 1 && width <= bounds.side && height <= bounds.side ? undefined : 'dimensions'
  } catch {
    return 'broken'
  }
}

/**
 * The one picture that is ever stored or served: the file decoded under a pixel bound and a time bound, turned upright, made to fit 1.200 px,
 * and written again as WebP. Nothing else of the file is carried over: no EXIF, so no location, no profile, no comment, no byte a stranger sent.
 */
export async function asWebp(bytes: Buffer): Promise<{ bytes: Buffer; width: number; height: number } | { refused: FileRefusal }> {
  const sharp = await decoder()
  try {
    for (const quality of [80, 60]) {
      const { data, info } = await sharp(bytes, { limitInputPixels: bounds.side ** 2 })
        .rotate()
        .resize({ width: bounds.widest, height: bounds.widest, fit: 'inside', withoutEnlargement: true })
        .webp({ quality })
        .timeout({ seconds: bounds.seconds })
        .toBuffer({ resolveWithObject: true })
      if (data.length <= bounds.stored) return { bytes: data, width: info.width, height: info.height }
    }
    return { refused: 'large' }
  } catch (error) {
    return { refused: /timeout/i.test(String(error)) ? 'slow' : 'broken' }
  }
}
