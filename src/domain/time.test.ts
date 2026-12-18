import { expect, test } from 'vitest'
import { hoursMinutesSeconds, secondsToVietnamMidnight } from './time'

const vietnam = (localTime: string) => Date.parse(`${localTime}+07:00`)

test('one second before midnight in Vietnam, one second is left', () => {
  expect(secondsToVietnamMidnight(vietnam('2026-12-18T23:59:59'))).toBe(1)
  expect(secondsToVietnamMidnight(vietnam('2026-12-18T23:59:59.999'))).toBe(1)
})

test('at midnight in Vietnam the deal ends, and a second later a full day starts again', () => {
  expect(secondsToVietnamMidnight(vietnam('2026-12-19T00:00:00'))).toBe(0)
  expect(secondsToVietnamMidnight(vietnam('2026-12-19T00:00:00.500'))).toBe(0)
  expect(secondsToVietnamMidnight(vietnam('2026-12-19T00:00:01'))).toBe(86_399)
})

test('midnight is Vietnam midnight whatever time zone the server runs in', () => {
  expect(secondsToVietnamMidnight(Date.parse('2026-12-18T17:00:00Z'))).toBe(0)
  expect(secondsToVietnamMidnight(Date.parse('2026-12-18T00:00:00Z'))).toBe(17 * 3_600)
  expect(secondsToVietnamMidnight(vietnam('2026-12-18T21:45:24'))).toBe(2 * 3_600 + 14 * 60 + 36)
})

test('the seconds left read as hours, minutes and seconds', () => {
  expect(hoursMinutesSeconds(2 * 3_600 + 14 * 60 + 36)).toEqual({ hours: 2, minutes: 14, seconds: 36 })
  expect(hoursMinutesSeconds(86_399)).toEqual({ hours: 23, minutes: 59, seconds: 59 })
  expect(hoursMinutesSeconds(0)).toEqual({ hours: 0, minutes: 0, seconds: 0 })
})
