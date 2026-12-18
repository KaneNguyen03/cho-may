import pg from 'pg'
import { readEnv } from '../src/server/db/env.mjs'
import { template, templateId } from './template.mjs'

const name = pg.escapeIdentifier

function upsert(table, row) {
  const key = table === 'sandboxes' ? ['id'] : ['sandbox_id', 'id']
  const columns = Object.keys(row)
  const updates = columns.filter((column) => !key.includes(column)).map((column) => `${name(column)} = excluded.${name(column)}`)
  return {
    text: `insert into ${name(table)} (${columns.map(name)}) values (${columns.map((_, index) => `$${index + 1}`)})
      on conflict (${key.map(name)}) do update set ${updates}`,
    values: Object.values(row),
  }
}

export async function writeTemplate(databaseUrl) {
  const client = new pg.Client({ connectionString: databaseUrl })
  await client.connect()
  try {
    await client.query('begin')
    const counts = []
    for (const [table, rows] of Object.entries(template)) {
      for (const row of rows) await client.query(upsert(table, row))
      const scope = table === 'sandboxes' ? 'id' : 'sandbox_id'
      const counted = await client.query(`select count(*)::int from ${name(table)} where ${scope} = $1`, [templateId])
      counts.push([table, counted.rows[0].count])
    }
    await client.query('commit')
    return Object.fromEntries(counts)
  } catch (error) {
    await client.query('rollback')
    throw error
  } finally {
    await client.end()
  }
}

if (import.meta.main) {
  const counts = await writeTemplate(readEnv().DATABASE_URL)
  console.log(`template ${templateId}`)
  for (const [table, count] of Object.entries(counts)) console.log(`  ${table}: ${count}`)
}
