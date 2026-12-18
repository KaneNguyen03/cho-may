import { expect, test } from 'vitest'
import { check } from './deps.mjs'

const before = { dependencies: { next: '16.5.3' }, devDependencies: { vitest: '5.1.2' } }

test('passes when nothing is added', () => {
  expect(check(before, before, [])).toEqual([])
})

test('passes a version change of a package already there', () => {
  expect(check(before, { ...before, dependencies: { next: '16.5.4' } }, [])).toEqual([])
})

test('passes an added package the plan section lists', () => {
  const after = { ...before, dependencies: { next: '16.5.3', zod: '4.6.7' } }
  expect(check(before, after, ['zod'])).toEqual([])
})

test.each(['dependencies', 'devDependencies', 'optionalDependencies', 'peerDependencies'])(
  'refuses an unlisted package added to %s',
  (field) => {
    const after = { ...before, [field]: { ...before[field], 'left-pad': '1.3.0' } }
    expect(check(before, after, ['zod'])).toEqual([
      'left-pad is added, and the plan section does not list it under Installs',
    ])
  },
)

test('treats a missing package.json as empty', () => {
  expect(check({}, before, ['next'])).toHaveLength(1)
})
