import { attachDatabasePool } from '@vercel/functions'
import { drizzle } from 'drizzle-orm/node-postgres'
import { Pool } from 'pg'
import { readEnv } from './env.mjs'
import * as schema from './schema'

function connect() {
  const pool = new Pool({ connectionString: readEnv().DATABASE_URL, connectionTimeoutMillis: 5_000 })
  pool.on('error', (error) => console.error(`database: an idle connection was lost: ${error.message}`))
  attachDatabasePool(pool)
  return drizzle({ client: pool, schema })
}

let db: ReturnType<typeof connect> | undefined

export function getDb() {
  return (db ??= connect())
}
