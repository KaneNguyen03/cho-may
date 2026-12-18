import { expect, test } from 'vitest'
import { check, globToRegExp } from './plan-scope.mjs'

const mayTouch = [
  'package.json',
  'src/app/{layout.tsx,page.tsx,globals.css}',
  'src/app/[locale]/cart/**',
  'src/ui/Header*',
  'scripts/{guards,qa}/**',
]
const tree = ['src/app/globals.css', 'src/app/globals.test.ts', 'src/server/data/cart.ts']

function outside(files, body = '') {
  return check({ files, tree, mayTouch, body }).map((problem) => problem.split(' ')[0])
}

test.each([
  ['src/app/{layout.tsx,page.tsx}', 'src/app/page.tsx', true],
  ['src/app/{layout.tsx,page.tsx}', 'src/app/other.tsx', false],
  ['scripts/{guards,qa}/**', 'scripts/qa/deep/save.sh', true],
  ['scripts/{guards,qa}/**', 'scripts/other/save.sh', false],
  ['src/app/[locale]/cart/**', 'src/app/[locale]/cart/page.tsx', true],
  ['src/app/[locale]/cart/**', 'src/app/l/cart/page.tsx', false],
  ['src/ui/Header*', 'src/ui/Header.test.tsx', true],
  ['src/ui/Header*', 'src/ui/Header/Menu.tsx', false],
  ['.env.example', 'xenv.example', false],
])('%s against %s is %s', (glob, file, matches) => {
  expect(globToRegExp(glob).test(file)).toBe(matches)
})

test('passes files the section lists', () => {
  expect(outside(['package.json', 'src/app/page.tsx', 'scripts/guards/brand.mjs'])).toEqual([])
})

test('refuses a file outside the section', () => {
  expect(outside(['src/app/page.tsx', 'next.config.ts'])).toEqual(['next.config.ts'])
})

test('counts a test file beside a listed file as listed', () => {
  expect(outside(['src/app/globals.test.ts'])).toEqual([])
})

test('refuses a test file beside a file the section does not list', () => {
  expect(outside(['src/server/data/cart.test.ts'])).toEqual(['src/server/data/cart.test.ts'])
})

test('counts the lockfile only when package.json changes', () => {
  expect(outside(['package.json', 'package-lock.json'])).toEqual([])
  expect(outside(['package-lock.json'])).toEqual(['package-lock.json'])
})

test('passes an outside file the description names with its reason', () => {
  const body = '- `next.config.ts`: the image optimiser is switched off here'
  expect(outside(['next.config.ts'], body)).toEqual([])
})

test('passes a file under a folder the description names with its reason', () => {
  const body = '`docs/qa/pr-1/` holds the captures of this pull request'
  expect(outside(['docs/qa/pr-1/phone.png'], body)).toEqual([])
})

test('refuses an outside file the description names without a reason', () => {
  expect(outside(['next.config.ts'], 'Also `next.config.ts`.')).toEqual(['next.config.ts'])
})
