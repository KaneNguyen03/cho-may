import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { crc32, deflateSync } from 'node:zlib'
import sharp from 'sharp'

export const { cases } = JSON.parse(readFileSync(new URL('./cases.json', import.meta.url), 'utf8'))

const be32 = (value) => Buffer.from([value >>> 24, value >>> 16, value >>> 8, value].map((byte) => byte & 255))
const le24 = (value) => Buffer.from([value, value >>> 8, value >>> 16].map((byte) => byte & 255))
const le32 = (value) => Buffer.concat([le24(value), Buffer.from([value >>> 24])])
const bytesOf = ({ hex, text }) => (text === undefined ? Buffer.from(hex, 'hex') : Buffer.from(text, 'latin1'))

function pngChunk(type, data) {
  const body = Buffer.concat([Buffer.from(type, 'latin1'), data])
  return Buffer.concat([be32(data.length), body, be32(crc32(body))])
}

function blankPng({ width, height }) {
  const header = Buffer.concat([be32(width), be32(height), Buffer.from([1, 0, 0, 0, 0])])
  const rows = deflateSync(Buffer.alloc((1 + Math.ceil(width / 8)) * height))
  return Buffer.concat([Buffer.from('\x89PNG\r\n\x1a\n', 'latin1'), pngChunk('IHDR', header), pngChunk('IDAT', rows), pngChunk('IEND', Buffer.alloc(0))])
}

async function picture({ format, width, height, alpha = false, progressive = false, orientation, location = false, space, profile }) {
  const channels = alpha ? 4 : 3
  const pattern = Buffer.alloc(width * height * channels)
  for (let at = 0; at < width * height; at++) {
    const [x, y] = [at % width, Math.floor(at / width)]
    pattern.set([(x * 255) / width, (y * 255) / height, (x * 7 + y * 3) % 256, (x * 255) / width].slice(0, channels), at * channels)
  }
  let made = sharp(pattern, { raw: { width, height, channels } })
  if (orientation) made = made.withMetadata({ orientation })
  if (location) made = made.withExif({ IFD3: { GPSLatitudeRef: 'N', GPSLatitude: '16/1 4/1 30/1', GPSLongitudeRef: 'E', GPSLongitude: '108/1 13/1 12/1' } })
  if (space) made = made.toColourspace(space)
  if (profile) made = made.withIccProfile(profile)
  return made.toFormat(format, format === 'webp' ? {} : { progressive }).toBuffer()
}

function jpegFrame(bytes) {
  let at = 2
  while (bytes[at + 1] !== 0xc0 && bytes[at + 1] !== 0xc2) at += 2 + bytes.readUInt16BE(at + 2)
  return at
}

const riff = (parts) => Buffer.concat([Buffer.from('RIFF'), le32(4 + parts.reduce((sum, part) => sum + part.length, 0)), Buffer.from('WEBP'), ...parts])
const webpChunk = (type, data) => Buffer.concat([Buffer.from(type), le32(data.length), data, Buffer.alloc(data.length & 1)])

const changes = {
  append: (bytes, more) => Buffer.concat([bytes, bytesOf(more)]),
  padTo: (bytes, length) => Buffer.concat([bytes, Buffer.alloc(length - bytes.length)]),
  cut: (bytes, part) => bytes.subarray(0, Math.floor(bytes.length * part)),
  repeat: (bytes, times) => Buffer.concat(Array(times).fill(bytes)),
  jpegSegment(bytes, { marker, text }) {
    const data = Buffer.from(text, 'latin1')
    const segment = Buffer.concat([Buffer.from(`ff${marker}`, 'hex'), Buffer.from([(data.length + 2) >>> 8, (data.length + 2) & 255]), data])
    return Buffer.concat([bytes.subarray(0, 2), segment, bytes.subarray(2)])
  },
  jpegSize(bytes, [width, height]) {
    const changed = Buffer.from(bytes)
    changed.writeUInt16BE(height, jpegFrame(bytes) + 5)
    changed.writeUInt16BE(width, jpegFrame(bytes) + 7)
    return changed
  },
  pngChunk(bytes, { type, hex }) {
    const data = bytes.indexOf('IDAT') - 4
    return Buffer.concat([bytes.subarray(0, data), pngChunk(type, Buffer.from(hex, 'hex')), bytes.subarray(data)])
  },
  pngUnfolding(bytes, { type, megabytes }) {
    const unfolding = deflateSync(Buffer.alloc(megabytes * 1024 * 1024))
    return changes.pngChunk(bytes, { type, hex: Buffer.concat([Buffer.from(type === 'iCCP' ? 'profile\0\0' : 'Comment\0\0', 'latin1'), unfolding]).toString('hex') })
  },
  pngDamage(bytes) {
    const changed = Buffer.from(bytes)
    changed[bytes.indexOf('IDAT') + 4 + Math.floor(bytes.readUInt32BE(bytes.indexOf('IDAT') - 4) / 2)] ^= 0xff
    return changed
  },
  webpFrames(bytes, count) {
    const frame = bytes.subarray(12)
    const size = Buffer.concat([le24(63), le24(63)])
    const shown = webpChunk('ANMF', Buffer.concat([le24(0), le24(0), size, le24(100), Buffer.from([0]), frame]))
    return riff([webpChunk('VP8X', Buffer.concat([Buffer.from([0x02, 0, 0, 0]), size])), webpChunk('ANIM', Buffer.alloc(6)), ...Array(count).fill(shown)])
  },
}

/** The bytes of one case, built from its parameters and from nothing else. */
export async function build({ made }) {
  const first = made.blankPng ? blankPng(made.blankPng) : made.picture ? await picture(made.picture) : bytesOf(made)
  return (made.then ?? []).reduce((bytes, change) => Object.entries(change).reduce((now, [how, by]) => changes[how](now, by), bytes), first)
}

/** The bytes of the case of this name. */
export function named(name) {
  const found = cases.find((each) => each.name === name)
  if (!found) throw new Error(`the golden set has no case named ${name}`)
  return build(found)
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const folder = process.argv[2] ?? 'golden-uploads'
  mkdirSync(folder, { recursive: true })
  for (const each of cases) writeFileSync(join(folder, `${each.name}.${each.claims.name.split('.').pop()}`), await build(each))
  console.log(`${cases.length} files written to ${folder}`)
}
