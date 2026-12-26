import { createHash, timingSafeEqual } from 'node:crypto'
import { connection } from 'next/server'
import { removeExpired } from '../../../../server/data/sandbox'
import { readSecret } from '../../../../server/db/env.mjs'

const digest = (text: string) => createHash('sha256').update(text).digest()

function sentByTheScheduler(request: Request) {
  try {
    const expected = `Bearer ${readSecret('CRON_SECRET')}`
    return timingSafeEqual(digest(request.headers.get('authorization') ?? ''), digest(expected))
  } catch {
    return false
  }
}

export async function GET(request: Request) {
  await connection()
  if (!sentByTheScheduler(request)) return new Response(null, { status: 401 })
  try {
    return Response.json(await removeExpired())
  } catch (error) {
    const cause = error instanceof Error ? (error.cause ?? error) : error
    console.error(`clean-up failed: ${cause instanceof Error ? cause.message : cause}`)
    return new Response(null, { status: 500 })
  }
}
