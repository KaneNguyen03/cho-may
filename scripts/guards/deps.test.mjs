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

test.each(['github:someone/vitest', 'latest', '^5.1.2', 'https://example.com/vitest.tgz', '5.x'])(
  'refuses a package moved to "%s", which is not one exact version',
  (version) => {
    expect(check(before, { ...before, devDependencies: { vitest: version } }, [])).toEqual([
      `vitest is set to "${version}", which is not one exact version`,
    ])
  },
)

test('refuses a listed package that is added without one exact version', () => {
  const after = { ...before, dependencies: { next: '16.5.3', zod: '^4.6.7' } }
  expect(check(before, after, ['zod'])).toEqual(['zod is set to "^4.6.7", which is not one exact version'])
})

test('passes a version that was already loose before the pull request', () => {
  const loose = { dependencies: { next: '^16.5.3' } }
  expect(check(loose, loose, [])).toEqual([])
})

test.each(['preinstall', 'install', 'postinstall', 'prepare'])('refuses a new or changed "%s" script', (name) => {
  expect(check(before, { ...before, scripts: { test: 'vitest run', [name]: 'node setup.js' } }, [])).toEqual([
    `the "${name}" script is new or changed, and npm runs it on every install`,
  ])
})

test('passes a script that npm does not run on install', () => {
  expect(check(before, { ...before, scripts: { test: 'vitest run --coverage' } }, [])).toEqual([])
})
