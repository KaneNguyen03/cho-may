import { expect, test } from 'vitest'
import { readEnv } from './env.mjs'

test.each([{}, { DATABASE_URL: '' }, { DATABASE_URL: undefined }])('names the variable that is missing from %j', (source) => {
  expect(() => readEnv(source)).toThrow(/^DATABASE_URL is not set$/)
})

test('returns the variables when every one is set', () => {
  expect(readEnv({ DATABASE_URL: 'postgres://localhost/shop', HOME: '/home/someone' })).toEqual({
    DATABASE_URL: 'postgres://localhost/shop',
  })
})
