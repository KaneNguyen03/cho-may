import { sql } from 'drizzle-orm'
import { getDb } from '../../../server/db/client'

export async function GET() {
  try {
    await getDb().execute(sql`select 1`)
    return new Response('ready')
  } catch (error) {
    console.error(`not ready: ${error instanceof Error ? error.message : error}`)
    return new Response('not ready', { status: 503 })
  }
}
