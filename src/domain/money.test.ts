import { expect, test } from 'vitest'
import { dong, mostVnd, portion } from './money'

test('an amount is whole đồng from nothing up to what the integer column holds', () => {
  expect(mostVnd).toBe(2 ** 31 - 1)
  for (const amount of [0, 1, 15_000, mostVnd]) expect(dong(amount)).toBe(amount)
})

test.each([-1, 0.5, 99_000.01, mostVnd + 1, Number.NaN, Number.POSITIVE_INFINITY, '5' as never, null as never])('%j is refused as an amount', (amount) => {
  expect(() => dong(amount)).toThrow(RangeError)
})

test('a portion is rounded down, and what is left over comes back with it', () => {
  expect(portion(10, 1, 3)).toEqual({ whole: 3, remainder: 1 })
  expect(portion(99, 1, 100)).toEqual({ whole: 0, remainder: 99 })
  expect(portion(100, 1, 100)).toEqual({ whole: 1, remainder: 0 })
  expect(portion(0, 7, 100)).toEqual({ whole: 0, remainder: 0 })
})

test('a portion is exact where floating point is not', () => {
  expect(Number.isSafeInteger(mostVnd * (mostVnd - 2))).toBe(false)
  expect(portion(mostVnd, mostVnd - 2, mostVnd)).toEqual({ whole: mostVnd - 2, remainder: 0 })
  expect(portion(mostVnd, mostVnd - 2, mostVnd - 1)).toEqual({ whole: mostVnd - 2, remainder: mostVnd - 2 })
})

test('a portion of something that is not money, by nothing, or larger than the column holds is refused', () => {
  expect(() => portion(1.5, 1, 2)).toThrow(RangeError)
  expect(() => portion(10, -1, 2)).toThrow(RangeError)
  expect(() => portion(10, 1, 0)).toThrow(RangeError)
  expect(() => portion(mostVnd, 2, 1)).toThrow(RangeError)
})
