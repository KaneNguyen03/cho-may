import { finish, isMain, read, trackedFiles } from './lib.mjs'

const folder = 'public/catalog/'
const photoFile = /^([a-z0-9]+(?:-[a-z0-9]+)*)-(400|800)\.webp$/
const freeLicence = /^\[(CC0 1\.0|Public domain|CC BY ([0-9.]+))\]\(([^)]+)\)$/
const deeds = { 'CC0 1.0': 'publicdomain/zero/1.0', 'Public domain': 'publicdomain/mark/1.0' }
const isFree = (licence) => {
  const [, label, version, url] = freeLicence.exec(licence) ?? []
  return Boolean(label) && url === `https://creativecommons.org/${deeds[label] ?? `licenses/by/${version}`}/`
}

export function creditRows(markdown) {
  return markdown
    .split('\n')
    .map((line) => line.split('|').map((cell) => cell.trim()))
    .filter((cells) => /^`[a-z0-9-]+`$/.test(cells[1] ?? ''))
    .map(([, photo, shows, author, licence, source]) => ({ photo: photo.slice(1, -1), shows, author, licence, source }))
}

export function check(files, markdown) {
  const problems = []
  const sizes = new Map()
  for (const file of files.filter((path) => path.startsWith(folder))) {
    const match = photoFile.exec(file.slice(folder.length))
    if (!match) problems.push(`${file} is not named <photo>-400.webp or <photo>-800.webp`)
    else sizes.set(match[1], [...(sizes.get(match[1]) ?? []), match[2]])
  }
  const rows = creditRows(markdown)
  const credited = new Set(rows.map((row) => row.photo))
  for (const [photo, cut] of sizes) {
    if (!credited.has(photo)) problems.push(`${folder}${photo}-*.webp has no credit row in docs/credits.md`)
    for (const width of ['400', '800'].filter((size) => !cut.includes(size)))
      problems.push(`${folder}${photo}-${width}.webp is missing`)
  }
  for (const row of rows) {
    if (!sizes.has(row.photo)) problems.push(`docs/credits.md credits ${row.photo}, and ${folder} has no file of it`)
    if (![row.shows, row.author, row.source].every(Boolean)) problems.push(`docs/credits.md: ${row.photo} lacks what it shows, its author or its source`)
    if (!isFree(row.licence ?? '')) problems.push(`docs/credits.md: ${row.photo} is not under CC0 1.0, public domain or CC BY`)
  }
  if (rows.length !== credited.size) problems.push('docs/credits.md credits a photo twice')
  return problems
}

if (isMain(import.meta)) finish('credits', check(trackedFiles(), read('docs/credits.md')))
