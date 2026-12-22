import { spawnSync } from 'node:child_process'
import { writeTemplate } from '../../seed/run.mjs'
import { template } from '../../seed/template.mjs'
import { readEnv } from '../../src/server/db/env.mjs'
import { applyMigrations } from '../../src/server/db/migrate.mjs'

export async function prepare(env = process.env, { data = template, log = console.log } = {}) {
  const { DATABASE_URL } = readEnv(env)
  const empty = Object.keys(data).filter((table) => data[table].length === 0)
  if (empty.length > 0) throw new Error(`the template has no rows in ${empty.join(', ')}`)
  const direct = env.DATABASE_URL_UNPOOLED || DATABASE_URL
  await applyMigrations(direct)
  log('migrations applied')
  const counts = await writeTemplate(direct, data)
  log(`template written: ${Object.entries(counts).map(([table, count]) => `${table} ${count}`).join(', ')}`)
}

if (import.meta.main) {
  try {
    await prepare()
  } catch (error) {
    console.error(`build stopped: ${error.message}`)
    const cause = error.cause
    if (cause) console.error(`because: ${cause.message || cause.errors?.map((each) => each.message).join('; ') || cause}`)
    process.exit(1)
  }
  process.exit(spawnSync('npm', ['run', 'build'], { stdio: 'inherit' }).status ?? 1)
}
