import { sql } from 'drizzle-orm'
import { getDb } from '../../../server/db/client'

export async function GET() {
  try {
    await getDb().execute(sql`select 1`)
    return new Response('ready')
  } catch (error) {
    const cause = error instanceof Error ? (error.cause ?? error) : error
    console.error(`not ready: ${cause instanceof Error ? cause.message : cause}`)
    return new Response('not ready', { status: 503 })
  }
}
