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

/**
 * Tables of seeded rows that a sandbox alive at a deploy may lack: after the template is written, a sandbox that holds no row of one is handed the template's.
 * An entry leaves this list in the first pull request after its own deploy is a day old, when every sandbox that lacked the rows has ended,
 * and at the latest before anything lets a visitor remove such rows: a sandbox that removed all of them would get them back.
 */
export const addedSinceSandboxesBegan = ['vouchers']

function handOn(table, columns) {
  const kept = columns.filter((column) => column !== 'sandbox_id').map(name)
  return `insert into ${name(table)} (sandbox_id, ${kept})
    select alive.id, ${kept.map((column) => `seeded.${column}`)} from ${name(table)} seeded, sandboxes alive
    where seeded.sandbox_id = $1 and not alive.is_template and alive.expires_at > now()
      and not exists (select 1 from ${name(table)} held where held.sandbox_id = alive.id)
    for key share of alive`
}

export async function writeTemplate(databaseUrl, data = template) {
  const client = new pg.Client({ connectionString: databaseUrl })
  await client.connect()
  try {
    await client.query('begin')
    for (const [table, rows] of Object.entries(data)) for (const row of rows) await client.query(upsert(table, row))
    const counts = []
    for (const [table, rows] of Object.entries(data).reverse()) {
      const ofTheTemplate = `${name(table)} where ${table === 'sandboxes' ? 'id' : 'sandbox_id'} = $1`
      const kept = rows.map((row) => row.id)
      await client.query(`delete from ${ofTheTemplate} and id <> all($2::uuid[])`, [templateId, kept])
      const counted = await client.query(`select count(*)::int from ${ofTheTemplate}`, [templateId])
      counts.unshift([table, counted.rows[0].count])
    }
    for (const table of addedSinceSandboxesBegan.filter((each) => data[each]?.length)) await client.query(handOn(table, Object.keys(data[table][0])), [templateId])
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
