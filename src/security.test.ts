import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { expect, test } from 'vitest'
import { dictionary } from './i18n/dictionaries'
import { locales } from './i18n/locales'
import * as held from './server/data/limits'

const root = new URL('../', import.meta.url)
const read = (file: string) => readFileSync(new URL(file, root), 'utf8')
const written = read('docs/security.md')
const windows: Record<number, string> = { 60: 'a minute', 900: '15 minutes', 3_600: 'an hour', 86_400: 'a day' }
const { limits } = held
const bounds = Object.fromEntries(Object.entries(held).filter(([name, value]) => typeof value === 'number' && name !== 'longestWindowSeconds'))

test('the table of limits in docs/security.md is the limits of the code, each counted in the file the table names', { timeout: 60_000 }, () => {
  const rows = [...written.matchAll(/^\| `(\w+)` \| (\d+) \| ([^|]+) \| [^|]+ \| `([^`]+)` \| [^|]+ \|$/gm)].map(([, name, most, within, file]) => ({ name, most: Number(most), within, file }))
  expect(rows.map(({ name, most, within }) => [name, most, within])).toEqual(Object.entries(limits).map(([name, { max, seconds }]) => [name, max, windows[seconds]]))
  for (const { name, file } of rows) expect(read(file), `${file} counts ${name}`).toMatch(new RegExp(`withinLimit\\([^)]*'${name}'`))
})

test('the table of bounds in docs/security.md is the bounds of the code, each held in the file the table names', { timeout: 60_000 }, () => {
  const rows = [...written.matchAll(/^\| `(\w+)` \| (\d+) \| [^|`]+ \| `([^`]+)` \| [^|]+ \|$/gm)].map(([, name, most, file]) => ({ name, most: Number(most), file }))
  expect(Object.fromEntries(rows.map(({ name, most }) => [name, most]))).toEqual(bounds)
  for (const { name, file } of rows) expect(read(file), `${file} holds ${name}`).toMatch(new RegExp(`\\b${name}\\b`))
})

test('a number a visitor is told when a bound is met is the bound', { timeout: 60_000 }, () => {
  for (const text of locales.map(dictionary)) {
    expect(text.refused.lines).toContain(String(held.cartLines))
    expect(text.checkout.said.lines).toContain(String(held.cartLines))
    expect(text.checkout.said.spent).toContain(String(held.checkoutsPerSandbox))
    expect(text.admin.said.spent).toContain(String(held.adminActionsPerSandbox))
  }
})

test('every file and every planted case the security document names is there', { timeout: 60_000 }, () => {
  const named = [...written.matchAll(/`([^`\s]+)`/g)].map((found) => found[1])
  const files = named.filter((each) => /^(src|e2e|evals|scripts|docs)\/|^eslint\.config\./.test(each) && !each.includes('*'))
  expect(files.length).toBeGreaterThan(30)
  for (const file of files) expect(existsSync(new URL(file.replace(/:\d+$/, ''), root)), file).toBe(true)
  const planted = named.filter((each) => /^[a-z]+(-[a-z]+){2,}$/.test(each))
  expect(planted.length).toBeGreaterThan(20)
  for (const each of planted) expect(existsSync(new URL(`evals/planted/${each}/case.json`, root)), each).toBe(true)
})

test('every test the security document quotes as a proof is a test of the repository', { timeout: 60_000 }, () => {
  const folders = ['src', 'e2e', 'scripts/guards']
  const tests = folders.flatMap((folder) => readdirSync(new URL(`${folder}/`, root), { recursive: true, encoding: 'utf8' }).filter((file) => /\.(test|e2e)\.(tsx?|mjs)$/.test(file)).map((file) => `${folder}/${file}`))
  const atTheRoot = readdirSync(root).filter((file) => file.endsWith('.test.ts'))
  const names = [...tests, ...atTheRoot].map((file) => read(file).replaceAll('\\', '')).join('\n')
  const proofs = written.split('\n').filter((line) => /^\| \d \| /.test(line)).flatMap((line) => [...line.matchAll(/"([^"]{25,})"/g)].map((found) => found[1].split(' …')[0].split('…')[0].replace(/[,.]$/, '')))
  expect(proofs.length).toBeGreaterThan(20)
  for (const proof of proofs) expect(names.includes(proof), proof).toBe(true)
})
