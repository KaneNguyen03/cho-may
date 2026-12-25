import { statSync } from 'node:fs'
import { join } from 'node:path'
import sharp from 'sharp'
import { finish, isMain, read, root, trackedFiles } from './lib.mjs'

export const limitBytes = 120_000

export function check(photos, nextConfig) {
  const problems = photos.flatMap(({ file, bytes, format, width, height }) => {
    const side = Number(/-(\d+)\.webp$/.exec(file)?.[1])
    return [
      bytes > limitBytes && `${file} is ${bytes} bytes, over the limit of ${limitBytes}`,
      format !== 'webp' && `${file} is ${format}, not WebP`,
      (width !== side || height !== side) && `${file} is ${width} × ${height}, not the ${side} px square its name says`,
    ].filter(Boolean)
  })
  if (!/images:\s*\{\s*unoptimized:\s*true\s*\}/.test(nextConfig))
    problems.push('next.config.ts does not set images: { unoptimized: true }, so the image optimiser is on')
  return problems
}

if (isMain(import.meta)) {
  const files = trackedFiles().filter((file) => file.startsWith('public/catalog/'))
  const photos = await Promise.all(
    files.map(async (file) => {
      const path = join(root, file)
      const { format, width, height } = await sharp(path).metadata().catch(() => ({ format: 'unreadable' }))
      return { file, bytes: statSync(path).size, format, width, height }
    }),
  )
  finish('image-budget', check(photos, read('next.config.ts')))
}
