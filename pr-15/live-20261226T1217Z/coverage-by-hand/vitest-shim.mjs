import { test as nodeTest } from 'node:test'
import assert from 'node:assert/strict'
import { isDeepStrictEqual } from 'node:util'

const title = (text, row, index) =>
  `${row && typeof row === 'object' && !Array.isArray(row) ? text.replace(/\$(\w+)/g, (_, key) => String(row[key])) : text.replace(/%[sj]/g, () => JSON.stringify(Array.isArray(row) ? row[0] : row))} #${index}`

export function test(name, run) {
  nodeTest(name, run)
}
test.each = (rows) => (text, run) => rows.forEach((row, index) => nodeTest(title(text, row, index), () => (Array.isArray(row) ? run(...row) : run(row))))

const same = (actual, expected) =>
  expected?.contains ? expected.contains.every((item) => actual.some((got) => isDeepStrictEqual(got, item))) : isDeepStrictEqual(actual, expected)

function threw(run, expected) {
  try {
    run()
  } catch (error) {
    if (typeof expected === 'function') return error instanceof expected
    if (typeof expected === 'string') return String(error.message).includes(expected)
    return true
  }
  return false
}

const matchers = (actual, said, wanted) => {
  const hold = (truth, what) => assert.equal(Boolean(truth), wanted, `${said ?? ''} ${what} (got ${JSON.stringify(actual, (_, value) => (typeof value === 'bigint' ? `${value}n` : value))})`)
  return {
    toBe: (expected) => hold(Object.is(actual, expected), `toBe ${String(expected)}`),
    toEqual: (expected) => hold(same(actual, expected), 'toEqual'),
    toBeNull: () => hold(actual === null, 'toBeNull'),
    toHaveLength: (length) => hold(actual.length === length, `toHaveLength ${length}`),
    toBeGreaterThan: (than) => hold(actual > than, `> ${than}`),
    toBeGreaterThanOrEqual: (than) => hold(actual >= than, `>= ${than}`),
    toBeLessThan: (than) => hold(actual < than, `< ${than}`),
    toBeLessThanOrEqual: (than) => hold(actual <= than, `<= ${than}`),
    toMatch: (pattern) => hold(pattern.test(actual), `toMatch ${pattern}`),
    toThrow: (expected) => hold(threw(actual, expected), 'toThrow'),
  }
}

export function expect(actual, said) {
  return { ...matchers(actual, said, true), not: matchers(actual, said, false) }
}
expect.arrayContaining = (contains) => ({ contains })
