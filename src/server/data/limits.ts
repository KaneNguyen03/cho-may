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
  search: { max: 60, seconds: 60 },
  checkout: { max: 20, seconds: 3_600 },
  review: { max: 20, seconds: 3_600 },
  uploadOverall: { max: 50, seconds: 86_400 },
} as const

export const sandboxesAlive = 400
export const sandboxHours = 24
export const uploadsPerSandbox = 6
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
    .slice(0, 4)
    .map((group) => Number.parseInt(group, 16).toString(16))
    .join(':')
}

export function addressKey(address: string) {
  return createHmac('sha256', readSecret('IP_HASH_SECRET')).update(network(address)).digest('hex')
}

export async function withinLimit(db: Database, action: keyof typeof limits, subject: string, at = new Date()) {
  const { max, seconds } = limits[action]
  const key = `${action}:${subject}`
  const windowStart = new Date(Math.floor(at.getTime() / (seconds * 1_000)) * seconds * 1_000).toISOString()
  const counted = await db.execute<{ count: number }>(sql`
    with passed as (
      delete from ${rateLimits} where ${rateLimits.key} = ${key} and ${rateLimits.windowStart} < ${windowStart}::timestamptz
    )
    insert into ${rateLimits} (key, window_start, count) values (${key}, ${windowStart}::timestamptz, 1)
    on conflict (key, window_start) do update set count = ${rateLimits.count} + 1
    returning count`)
  return counted.rows[0].count <= max
}
