import { cpSync, existsSync, mkdtempSync, readdirSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { basename, join, relative } from 'node:path'
import { atBase, changedFiles, finish, isMain, read, root, run } from './lib.mjs'

const schema = 'src/server/db/schema.ts'
const folder = 'src/server/db/migrations'
const destructive = /\b(drop|truncate)\b|\bdelete\s+from\b/i

export function unapproved(migrations, decisions) {
  return Object.entries(migrations)
    .filter(([file, sql]) => destructive.test(sql) && !decisions.includes(`\`${basename(file)}\``))
    .map(
      ([file]) =>
        `${file} drops or deletes data, and docs/decisions.md on main does not name \`${basename(file)}\` as approved by the owner`,
    )
}

export function unmigrated(schemaFile, migrationsFolder, directory = root) {
  const copy = mkdtempSync(join(tmpdir(), 'migrations-'))
  try {
    cpSync(join(directory, migrationsFolder), copy, { recursive: true })
    const out = relative(directory, copy)
    run('npx', ['--no-install', 'drizzle-kit', 'generate', '--dialect', 'postgresql', '--schema', schemaFile, '--out', out], {
      cwd: directory,
    })
    return readdirSync(copy)
      .filter((file) => file.endsWith('.sql') && !existsSync(join(directory, migrationsFolder, file)))
      .map(() => `${schemaFile} has changes that no migration in ${migrationsFolder} carries: run "npx drizzle-kit generate"`)
  } catch (error) {
    return [`drizzle-kit could not compare ${schemaFile} with ${migrationsFolder}: ${error.stderr || error.message}`]
  } finally {
    rmSync(copy, { recursive: true, force: true })
  }
}

if (isMain(import.meta)) {
  const changed = changedFiles().filter((file) => file.startsWith(`${folder}/`) && file.endsWith('.sql'))
  const migrations = Object.fromEntries(changed.filter((file) => existsSync(join(root, file))).map((file) => [file, read(file)]))
  finish('migrations', [...unmigrated(schema, folder), ...unapproved(migrations, atBase('docs/decisions.md') ?? '')])
}
