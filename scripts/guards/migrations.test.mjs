import { mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { join, relative } from 'node:path'
import { afterAll, expect, test } from 'vitest'
import { root, run } from './lib.mjs'
import { unapproved, unmigrated } from './migrations.mjs'

const adds = 'ALTER TABLE "shops" ADD CONSTRAINT "shops_owner" FOREIGN KEY ("owner_id") REFERENCES "users"("id") ON DELETE cascade;'
const approval = '| D9 | The owner approved `0007_tidy.sql`, which drops the old column. |'

test('passes a migration that only adds, even one whose foreign key says ON DELETE', () => {
  expect(unapproved({ 'migrations/0001_shops.sql': adds }, '')).toEqual([])
})

test.each([
  'DROP TABLE "users";',
  'ALTER TABLE "users" DROP COLUMN "email";',
  'alter table users drop constraint users_wallet_not_negative;',
  'TRUNCATE "users";',
  'DELETE FROM "users";',
  'delete\n  from users where id is not null;',
])('refuses "%s" in a migration the owner has not approved', (sql) => {
  expect(unapproved({ 'migrations/0007_tidy.sql': `${adds}\n${sql}` }, 'Nothing is approved here.')).toEqual([
    'migrations/0007_tidy.sql drops or deletes data, and docs/decisions.md on main does not name `0007_tidy.sql` as approved by the owner',
  ])
})

test('passes a migration that drops, once the decisions on main name it', () => {
  expect(unapproved({ 'migrations/0007_tidy.sql': 'DROP TABLE "users";' }, approval)).toEqual([])
})

test('an approval of one migration does not cover another', () => {
  expect(unapproved({ 'migrations/0008_more.sql': 'DROP TABLE "shops";' }, approval)).toHaveLength(1)
})

const fixture = mkdtempSync(join(root, 'node_modules/.migrations-guard-'))
const schema = join(relative(root, fixture), 'schema.ts')
const migrations = join(relative(root, fixture), 'migrations')
const table = (columns) =>
  `import { integer, pgTable } from 'drizzle-orm/pg-core'\nexport const things = pgTable('things', { ${columns} })\n`
const generate = () => run('npx', ['--no-install', 'drizzle-kit', 'generate', '--dialect', 'postgresql', '--schema', schema, '--out', migrations])

afterAll(() => {
  rmSync(fixture, { recursive: true, force: true })
})

test('finds a schema change that no migration carries, and nothing once the migration is generated', { timeout: 120_000 }, () => {
  mkdirSync(join(root, migrations))
  writeFileSync(join(root, schema), table('id: integer()'))
  expect(unmigrated(schema, migrations)).toEqual([
    `${schema} has changes that no migration in ${migrations} carries: run "npx drizzle-kit generate"`,
  ])
  expect(readdirSync(join(root, migrations))).toEqual([])

  generate()
  expect(unmigrated(schema, migrations)).toEqual([])

  writeFileSync(join(root, schema), table('id: integer(), size: integer()'))
  expect(unmigrated(schema, migrations)).toHaveLength(1)
})

test('says so when drizzle-kit cannot read the schema', { timeout: 60_000 }, () => {
  expect(unmigrated('no/such/schema.ts', migrations)).toEqual([expect.stringContaining('drizzle-kit could not compare')])
})
