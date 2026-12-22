import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, relative } from 'node:path'
import { afterAll, beforeAll, expect, test } from 'vitest'
import { root, run } from './lib.mjs'
import { rewritten, unapproved, unmigrated } from './migrations.mjs'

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

const repository = mkdtempSync(join(tmpdir(), 'migrations-history-'))
const git = (...args) =>
  execFileSync('git', ['-c', 'user.name=guard', '-c', 'user.email=guard@example.com', '-c', 'commit.gpgsign=false', ...args], {
    cwd: repository,
  })
const journal = (...whens) =>
  JSON.stringify({ version: '7', dialect: 'postgresql', entries: whens.map((when, idx) => ({ idx, when, tag: `000${idx}_step` })) })

function put(file, text) {
  mkdirSync(dirname(join(repository, file)), { recursive: true })
  writeFileSync(join(repository, file), text)
}

function pullRequest(change) {
  git('checkout', '--quiet', '--force', '-B', 'work', 'merged')
  change()
  git('add', '--all')
  git('commit', '--quiet', '--message', 'the pull request')
  return rewritten('db/migrations', { repository, from: 'merged', to: 'HEAD' })
}

beforeAll(() => {
  git('init', '--quiet')
  put('db/schema.ts', 'stock >= 0')
  put('db/migrations/0000_step.sql', 'CHECK ("stock" >= 0)')
  put('db/migrations/meta/0000_snapshot.json', '{"value":"stock >= 0"}')
  put('db/migrations/meta/_journal.json', journal(1000))
  git('add', '--all')
  git('commit', '--quiet', '--message', 'what is merged')
  git('tag', 'merged')
})

const neverEdited = 'a merged migration is never edited, a new migration follows it'

test('refuses an edit of a merged migration, even when the schema and the snapshot are edited to agree with it', () => {
  const problems = pullRequest(() => {
    put('db/schema.ts', 'stock >= -5')
    put('db/migrations/0000_step.sql', 'CHECK ("stock" >= -5)')
    put('db/migrations/meta/0000_snapshot.json', '{"value":"stock >= -5"}')
  })
  expect(problems).toEqual([
    `db/migrations/0000_step.sql is already merged, and the pull request changes it: ${neverEdited}`,
    `db/migrations/meta/0000_snapshot.json is already merged, and the pull request changes it: ${neverEdited}`,
  ])
})

test('refuses the deletion of a merged migration', () => {
  expect(pullRequest(() => rmSync(join(repository, 'db/migrations/0000_step.sql')))).toEqual([
    `db/migrations/0000_step.sql is already merged, and the pull request deletes it: ${neverEdited}`,
  ])
})

test.each([
  ['runs the merged migration again', journal(2000)],
  ['forgets the merged migration', journal()],
  ['is not JSON', 'entries'],
])('refuses a journal that %s', (_, text) => {
  expect(pullRequest(() => put('db/migrations/meta/_journal.json', text))).toHaveLength(1)
})

test('passes a new migration that follows the merged one and only adds its entry to the journal', () => {
  const problems = pullRequest(() => {
    put('db/schema.ts', 'stock >= 0, size > 0')
    put('db/migrations/0001_step.sql', 'ADD CHECK ("size" > 0)')
    put('db/migrations/meta/0001_snapshot.json', '{"value":"size > 0"}')
    put('db/migrations/meta/_journal.json', journal(1000, 3000))
  })
  expect(problems).toEqual([])
})

const skipped = (tag, when, before, then) =>
  `db/migrations/meta/_journal.json dates ${tag} at ${when}, not after ${before} at ${then}: drizzle applies a migration only when it is newer than the last one applied, so production would skip it; generate it again`

test.each([
  ['at the same moment as', 1000],
  ['before', 500],
])('refuses a new migration dated %s the merged one', (_, when) => {
  const problems = pullRequest(() => {
    put('db/migrations/0001_step.sql', 'ADD CHECK ("size" > 0)')
    put('db/migrations/meta/_journal.json', journal(1000, when))
  })
  expect(problems).toEqual([skipped('0001_step', when, '0000_step', 1000)])
})

test('two new migrations may follow the merged one in either order, since one run applies both', () => {
  expect(pullRequest(() => put('db/migrations/meta/_journal.json', journal(1000, 3000, 2000)))).toEqual([])
})

const fixture = mkdtempSync(join(root, 'node_modules/.migrations-guard-'))
const schema = join(relative(root, fixture), 'schema.ts')
const migrations = join(relative(root, fixture), 'migrations')
const table = (columns) =>
  `import { integer, pgTable } from 'drizzle-orm/pg-core'\nexport const things = pgTable('things', { ${columns} })\n`
const generate = () => run('npx', ['--no-install', 'drizzle-kit', 'generate', '--dialect', 'postgresql', '--schema', schema, '--out', migrations])

afterAll(() => {
  rmSync(fixture, { recursive: true, force: true })
  rmSync(repository, { recursive: true, force: true })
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
