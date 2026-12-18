import { readFileSync } from 'node:fs'
import { expect, test } from 'vitest'
import { check } from './pr-title.mjs'

const plan = JSON.parse(
  readFileSync(new URL('../../docs/process/plan-scope.json', import.meta.url), 'utf8'),
)
const planText = readFileSync(new URL('../../docs/plan.md', import.meta.url), 'utf8')
const planTwo = 'chore(harness): agent rules, guards and kept test logs'

function planSection(number) {
  const start = planText.indexOf(`\n## PR ${number} — `)
  const end = planText.indexOf('\n## PR ', start + 1)
  return planText.slice(start, end < 0 ? undefined : end)
}

function quoted(section, label) {
  const line = new RegExp(`^- \\*\\*${label}:\\*\\* (.*)$`, 'm').exec(section)[1]
  return [...line.matchAll(/`([^`]+)`/g)].map((match) => match[1])
}

test.each([
  'feat(cart): cart',
  'fix: a price rounded the wrong way',
  'docs: design and plan',
  'chore(deps): update vitest',
])('accepts "%s" on a pull request that says it is not a plan one', (title) => {
  expect(check(title, 'A small fix.\n\nNot a plan PR.', plan)).toEqual([])
})

test('accepts a plan title without the marker, and still knows which plan PR it is', () => {
  expect(check('feat(cart): cart', '', plan)).toEqual([])
})

test.each(['', 'Fixes the rounding.', 'This is for plan PR 5.', 'It is not a plan PR.'])(
  'refuses a description that does not say what the pull request is: %j',
  (body) => {
    expect(check('fix: a price rounded the wrong way', body, plan)).toEqual([
      'the description has no line that starts "Plan PR <n>", and none that starts "Not a plan PR"',
    ])
  },
)

test('finds the marker on any line, so a plan title that is one word off is refused', () => {
  const title = 'feat(shop): app shell, languages and home page'
  expect(check(title, 'What this does.\r\nPlan PR 5 of the plan.', plan)).toEqual([
    `plan PR 5 is titled "feat(shop): app shell, languages and the home page", not "${title}"`,
  ])
})

test.each([
  'Add the cart',
  'feat(cart) cart',
  'feat(Cart): cart',
  'feature(cart): cart',
  'feat(cart):cart',
  'feat(cart): ',
])('refuses "%s"', (title) => {
  expect(check(title, 'Not a plan PR', plan)).toHaveLength(1)
})

test('accepts a plan pull request that carries the plan title', () => {
  expect(check(planTwo, 'Plan PR 2: the harness.', plan)).toEqual([])
})

test('refuses a plan pull request whose title is not the plan title', () => {
  expect(check('chore(harness): guards', 'Plan PR 2: the harness.', plan)).toEqual([
    `plan PR 2 is titled "${planTwo}", not "chore(harness): guards"`,
  ])
})

test('refuses a plan number the plan does not have', () => {
  expect(check('feat(shop): more', 'Plan PR 99', plan)).toEqual(['the plan has no PR 99'])
})

test('plan-scope.json carries every title of docs/plan.md', () => {
  const titles = Object.fromEntries(
    [...planText.matchAll(/^## PR (\d+) — `([^`]+)`$/gm)].map(([, number, title]) => [number, title]),
  )
  expect(Object.fromEntries(Object.entries(plan).map(([number, entry]) => [number, entry.title]))).toEqual(
    titles,
  )
})

test.each(Object.keys(plan))('plan-scope.json allows PR %s nothing the plan does not name', (number) => {
  const section = planSection(number)
  expect(quoted(section, 'May touch')).toEqual(expect.arrayContaining(plan[number].mayTouch))
  expect(quoted(section, 'Installs')).toEqual(expect.arrayContaining(plan[number].installs))
})
