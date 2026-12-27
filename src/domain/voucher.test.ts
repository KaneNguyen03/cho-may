import { expect, test } from 'vitest'
import { mostVnd } from './money'
import golden from '../../evals/golden/pricing.json'
import { discountOf, faultOf, firstDay, isADay, lastDay, mostUses, refusalOf, type Voucher } from './voucher'

const starts = Date.parse('2026-12-01T00:00:00+07:00')
const ends = Date.parse('2027-01-01T00:00:00+07:00')

const tenPerCent: Voucher = {
  kind: 'percent',
  value: 10,
  maxDiscountVnd: 30_000,
  minSpendVnd: 100_000,
  startsAt: new Date(starts),
  endsAt: new Date(ends),
  usageLimit: 100,
  usedCount: 99,
  active: true,
}
const during = { subtotalVnd: 100_000, at: new Date(starts + 1), usedByBuyer: false }
const percent = (value: number, maxDiscountVnd: number | null = null): Voucher => ({ ...tenPerCent, value, maxDiscountVnd })
const fixed = (value: number): Voucher => ({ ...tenPerCent, kind: 'fixed', value, maxDiscountVnd: null })

test('a code that is active, in its dates, under its limit, new to the buyer and at its minimum spend can be used', () => {
  expect(refusalOf(tenPerCent, during)).toBeNull()
})

test('a code is on from the instant it starts and off from the instant it ends', () => {
  expect(refusalOf(tenPerCent, { ...during, at: new Date(starts - 1) })).toBe('not-started')
  expect(refusalOf(tenPerCent, { ...during, at: new Date(starts) })).toBeNull()
  expect(refusalOf(tenPerCent, { ...during, at: new Date(ends - 1) })).toBeNull()
  expect(refusalOf(tenPerCent, { ...during, at: new Date(ends) })).toBe('ended')
})

test('the last use is allowed and the one after it is not', () => {
  expect(refusalOf({ ...tenPerCent, usedCount: 99 }, during)).toBeNull()
  expect(refusalOf({ ...tenPerCent, usedCount: 100 }, during)).toBe('used-up')
  expect(refusalOf({ ...tenPerCent, usedCount: 101 }, during)).toBe('used-up')
  expect(refusalOf({ ...tenPerCent, usageLimit: 0, usedCount: 0 }, during)).toBe('used-up')
})

test('the minimum spend is reached at exactly its amount', () => {
  expect(refusalOf(tenPerCent, { ...during, subtotalVnd: 99_999 })).toBe('below-minimum')
  expect(refusalOf(tenPerCent, { ...during, subtotalVnd: 100_000 })).toBeNull()
  expect(refusalOf({ ...tenPerCent, minSpendVnd: 0 }, { ...during, subtotalVnd: 0 })).toBeNull()
})

test('a code with several things wrong gives the first reason, in the order the design lists them', () => {
  const wrong = { ...tenPerCent, active: false, endsAt: new Date(starts), usedCount: 100 }
  const use = { subtotalVnd: 1, at: new Date(starts), usedByBuyer: true }
  expect(refusalOf(wrong, use)).toBe('inactive')
  expect(refusalOf({ ...wrong, active: true }, { ...use, at: new Date(starts - 1) })).toBe('not-started')
  expect(refusalOf({ ...wrong, active: true }, use)).toBe('ended')
  expect(refusalOf({ ...wrong, active: true, endsAt: new Date(ends) }, use)).toBe('used-up')
  expect(refusalOf({ ...wrong, active: true, endsAt: new Date(ends), usedCount: 0 }, use)).toBe('already-used')
  expect(refusalOf({ ...wrong, active: true, endsAt: new Date(ends), usedCount: 0 }, { ...use, usedByBuyer: false })).toBe('below-minimum')
})

test('a value that cannot be compared refuses the code, never lets it through', () => {
  const nothing = undefined as never
  expect(refusalOf({ ...tenPerCent, active: nothing }, during)).toBe('inactive')
  expect(refusalOf({ ...tenPerCent, startsAt: new Date('never') }, during)).toBe('not-started')
  expect(refusalOf(tenPerCent, { ...during, at: new Date(Number.NaN) })).toBe('not-started')
  expect(refusalOf({ ...tenPerCent, endsAt: nothing }, during)).toBe('ended')
  expect(refusalOf({ ...tenPerCent, usageLimit: Number.NaN }, during)).toBe('used-up')
  expect(refusalOf({ ...tenPerCent, usedCount: nothing }, during)).toBe('used-up')
  expect(refusalOf({ ...tenPerCent, minSpendVnd: Number.NaN }, during)).toBe('below-minimum')
  expect(refusalOf(tenPerCent, { ...during, usedByBuyer: nothing })).toBe('already-used')
  expect(refusalOf({ ...tenPerCent, active: 'yes' as never }, during)).toBe('inactive')
  expect(() => refusalOf(tenPerCent, { ...during, subtotalVnd: 100_000.5 })).toThrow(RangeError)
})

test('a percentage is rounded down to whole đồng', () => {
  expect(discountOf(percent(1), 99)).toBe(0)
  expect(discountOf(percent(1), 100)).toBe(1)
  expect(discountOf(percent(1), 199)).toBe(1)
  expect(discountOf(percent(33), 100_000)).toBe(33_000)
  expect(discountOf(percent(33), 100_001)).toBe(33_000)
  expect(discountOf(percent(33), 100_004)).toBe(33_001)
  expect(discountOf(percent(99), mostVnd)).toBe(2_126_008_810)
  expect(discountOf(percent(100), 123_457)).toBe(123_457)
})

test('a percentage stops at its cap, and a code with no cap has none', () => {
  expect(discountOf(percent(10, 30_000), 299_990)).toBe(29_999)
  expect(discountOf(percent(10, 30_000), 300_000)).toBe(30_000)
  expect(discountOf(percent(10, 30_000), 300_010)).toBe(30_000)
  expect(discountOf(percent(10, 0), 300_000)).toBe(0)
  expect(discountOf(percent(10), 3_000_000)).toBe(300_000)
})

test('no code takes off more than the subtotal', () => {
  expect(discountOf(fixed(20_000), 150_000)).toBe(20_000)
  expect(discountOf(fixed(50_000), 50_000)).toBe(50_000)
  expect(discountOf(fixed(50_000), 49_999)).toBe(49_999)
  expect(discountOf(fixed(50_000), 0)).toBe(0)
  expect(discountOf(percent(100, 50_000), 49_999)).toBe(49_999)
})

test.each([
  ['a percentage of 0', percent(0)],
  ['a percentage of 101', percent(101)],
  ['a percentage of 2.5', percent(2.5)],
  ['a percentage that is not a number', percent(Number.NaN)],
  ['a cap that is not whole đồng', percent(10, 0.5)],
  ['a fixed amount of nothing', fixed(0)],
  ['a fixed amount below nothing', fixed(-1)],
  ['a fixed amount larger than the column holds', fixed(mostVnd + 1)],
  ['a fixed amount that is not whole đồng', fixed(20_000.5)],
  ['a kind nobody knows', { ...tenPerCent, kind: 'half' as never }],
])('%s is refused, never worked around', (_, voucher) => {
  expect(() => discountOf(voucher, 200_000)).toThrow(RangeError)
})

test('a subtotal that is not money is refused', () => {
  expect(() => discountOf(tenPerCent, 200_000.5)).toThrow(RangeError)
  expect(() => discountOf(fixed(20_000), -1)).toThrow(RangeError)
})

test.each([
  [{}, null],
  [{ kind: 'fixed', value: 20_000, maxDiscountVnd: null }, null],
  [{ value: 100, maxDiscountVnd: null, minSpendVnd: 0, usageLimit: 1 }, null],
  [{ kind: 'bogof' }, 'kind'],
  [{ value: 0 }, 'value'],
  [{ value: 101 }, 'value'],
  [{ value: 7.5 }, 'value'],
  [{ value: '10' }, 'value'],
  [{ kind: 'fixed', value: mostVnd + 1, maxDiscountVnd: null }, 'value'],
  [{ maxDiscountVnd: 0 }, 'maxDiscountVnd'],
  [{ kind: 'fixed', value: 20_000, maxDiscountVnd: 5_000 }, 'maxDiscountVnd'],
  [{ minSpendVnd: -1 }, 'minSpendVnd'],
  [{ minSpendVnd: Number.NaN }, 'minSpendVnd'],
  [{ usageLimit: 0 }, 'usageLimit'],
  [{ usageLimit: mostUses + 1 }, 'usageLimit'],
  [{ endsAt: new Date(starts) }, 'dates'],
  [{ startsAt: new Date(Number.NaN) }, 'dates'],
  [{ endsAt: '2027-01-01' }, 'dates'],
  [{ startsAt: new Date('0000-01-01T00:00:00Z') }, 'dates'],
  [{ startsAt: new Date('1999-12-30T23:59:59Z') }, 'dates'],
  [{ endsAt: new Date('2100-01-02T00:00:01Z') }, 'dates'],
  [{ endsAt: new Date('9999-12-31T00:00:00Z') }, 'dates'],
])('a new code with %j has the fault %j', (changed, fault) => {
  expect(faultOf({ ...tenPerCent, ...(changed as object) })).toBe(fault)
})

test('every code of the golden set may be made, and a code that may be made never makes the pricing rules throw, takes off no more than the subtotal and no more than its cap', () => {
  for (const [code, rule] of Object.entries(golden.vouchers)) expect(faultOf({ ...rule, kind: rule.kind as Voucher['kind'], startsAt: new Date(rule.startsAt), endsAt: new Date(rule.endsAt) }), code).toBeNull()
  const made = [percent(1), percent(100), percent(33, 1), percent(50, mostVnd), fixed(1), fixed(mostVnd)]
  for (const voucher of made) {
    expect(faultOf(voucher)).toBeNull()
    for (const subtotalVnd of [1, 99_999, 100_000, mostVnd]) {
      const off = discountOf(voucher, subtotalVnd)
      expect(off >= 0 && off <= subtotalVnd && off <= (voucher.maxDiscountVnd ?? mostVnd), `${voucher.kind} ${voucher.value} off ${subtotalVnd}`).toBe(true)
    }
  }
})

test.each([
  ['2027-02-28', true],
  ['2028-02-29', true],
  [firstDay, true],
  [lastDay, true],
  ['2027-02-29', false],
  ['2027-02-30', false],
  ['2027-04-31', false],
  ['2027-13-01', false],
  ['2027-00-10', false],
  ['2027-01-00', false],
  ['1999-12-31', false],
  ['2100-01-01', false],
  ['0000-01-01', false],
  ['0001-01-01', false],
  ['9999-12-31', false],
  ['2027-1-1', false],
  ['2027-01-01T00:00', false],
  [' 2027-01-01', false],
  ['hôm nay', false],
  ['', false],
  [20270101, false],
  [null, false],
])('%j is a day of the calendar from 2000 to 2099: %j', (typed, real) => {
  expect(isADay(typed)).toBe(real)
})
