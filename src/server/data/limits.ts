import { createHmac } from 'node:crypto'
import { isIPv4, isIPv6 } from 'node:net'
import { sql } from 'drizzle-orm'
import type { NodePgQueryResultHKT } from 'drizzle-orm/node-postgres'
import type { PgDatabase } from 'drizzle-orm/pg-core'
import { readSecret } from '../db/env.mjs'
import type * as schema from '../db/schema'
import { rateLimits } from '../db/schema'

type Database = PgDatabase<NodePgQueryResultHKT, typeof schema>

export const limits = {
  sandboxPerAddress: { max: 5, seconds: 3_600 },
  sandboxOverall: { max: 120, seconds: 3_600 },
  signIn: { max: 10, seconds: 900 },
  register: { max: 5, seconds: 3_600 },
  session: { max: 30, seconds: 60 },
  passwordWork: { max: 30, seconds: 3_600 },
  search: { max: 60, seconds: 60 },
  cart: { max: 120, seconds: 60 },
  checkout: { max: 20, seconds: 3_600 },
  cancel: { max: 60, seconds: 3_600 },
  seller: { max: 30, seconds: 60 },
  review: { max: 20, seconds: 3_600 },
  admin: { max: 30, seconds: 60 },
  uploadOverall: { max: 50, seconds: 86_400 },
  uploadAttempt: { max: 30, seconds: 3_600 },
  media: { max: 60, seconds: 3_600 },
  mediaOverall: { max: 300, seconds: 86_400 },
} as const

export const sandboxesAlive = 400
export const sandboxesAlivePerAddress = 5
export const sandboxHours = 24
export const checkoutsPerSandbox = 12
export const cartLines = 8
export const reviewsPerSandbox = 30
export const adminActionsPerSandbox = 60
export const uploadsPerSandbox = 6
export const shopsPerSandbox = 8
export const categoriesPerSandbox = 20
export const vouchersPerSandbox = 20
export const productsPerShop = 20
export const photosPerProduct = 4
export const mostInStock = 9_999
export const longestWindowSeconds = Math.max(...Object.values(limits).map((limit) => limit.seconds))

function network(address: string) {
  if (isIPv4(address)) return address
  if (!isIPv6(address)) return 'unknown'
  const mapped = address.slice(address.lastIndexOf(':') + 1)
  if (isIPv4(mapped)) return mapped
  const [head, tail] = address
    .split('%')[0]
    .split('::')
    .map((part) => part.split(':').filter(Boolean))
  const groups = tail ? [...head, ...Array<string>(8 - head.length - tail.length).fill('0'), ...tail] : head
  return groups
    .slice(0, 3)
    .map((group) => Number.parseInt(group, 16).toString(16))
    .join(':')
}

export function secretKey(value: string) {
  return createHmac('sha256', readSecret('IP_HASH_SECRET')).update(value).digest('hex')
}

export function addressKey(address: string) {
  return secretKey(network(address))
}

export async function withinLimit(db: Database, action: keyof typeof limits, subject: string, at?: Date) {
  const { max, seconds } = limits[action]
  const key = `${action}:${subject}`
  const moment = at ? sql`${at.toISOString()}::timestamptz` : sql`now()`
  const windowStart = sql`to_timestamp(floor(extract(epoch from ${moment}) / ${seconds}::int) * ${seconds}::int)`
  const counted = await db.execute<{ count: number }>(sql`
    with passed as (
      delete from ${rateLimits} where ${rateLimits.key} = ${key} and ${rateLimits.windowStart} < ${windowStart}
    )
    insert into ${rateLimits} (key, window_start, count) values (${key}, ${windowStart}, 1)
    on conflict (key, window_start) do update set count = ${rateLimits.count} + 1
    returning count`)
  return counted.rows[0].count <= max
}

/** Takes one back off the count of the window that holds `at`, never below zero: for a count taken for something that then did not happen. */
export async function giveBack(db: Database, action: keyof typeof limits, subject: string, at: Date) {
  const { seconds } = limits[action]
  const windowStart = sql`to_timestamp(floor(extract(epoch from ${at.toISOString()}::timestamptz) / ${seconds}::int) * ${seconds}::int)`
  await db.execute(sql`
    update ${rateLimits} set count = ${rateLimits.count} - 1
    where ${rateLimits.key} = ${`${action}:${subject}`} and ${rateLimits.windowStart} = ${windowStart} and ${rateLimits.count} > 0`)
}
