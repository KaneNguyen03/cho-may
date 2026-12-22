import { cpSync, existsSync, mkdtempSync, readdirSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { basename, join, relative } from 'node:path'
import { isDeepStrictEqual } from 'node:util'
import { atBase, base, changedFiles, finish, head, isMain, read, root, run } from './lib.mjs'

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

function onlyAppends(before, after) {
  try {
    const [was, is] = [JSON.parse(before), JSON.parse(after)]
    return isDeepStrictEqual({ ...is, entries: is.entries.slice(0, was.entries.length) }, was)
  } catch {
    return false
  }
}

function skipped(journal, before, after) {
  try {
    const merged = JSON.parse(before).entries
    const latest = merged.reduce((last, entry) => (entry.when > last.when ? entry : last))
    return JSON.parse(after)
      .entries.slice(merged.length)
      .filter((entry) => !(entry.when > latest.when))
      .map(
        (entry) =>
          `${journal} dates ${entry.tag} at ${entry.when}, not after ${latest.tag} at ${latest.when}: drizzle applies a migration only when it is newer than the last one applied, so production would skip it; generate it again`,
      )
  } catch {
    return []
  }
}

export function rewritten(migrationsFolder, { repository = root, from = base, to = head } = {}) {
  const git = (...args) => run('git', args, { cwd: repository })
  const fork = git('merge-base', from, to)
  const journal = `${migrationsFolder}/meta/_journal.json`
  const journalAt = (commit) => atBase(journal, { repository, commit })
  const changes = git('diff', '--name-status', '--no-renames', fork, to, '--', migrationsFolder)
    .split('\n')
    .filter(Boolean)
    .map((line) => line.split('\t'))
    .filter(([status]) => status !== 'A')
    .filter(([status, file]) => !(status === 'M' && file === journal && onlyAppends(journalAt(fork), journalAt(to))))
    .map(
      ([status, file]) =>
        `${file} is already merged, and the pull request ${status === 'D' ? 'deletes' : 'changes'} it: a merged migration is never edited, a new migration follows it`,
    )
  return [...changes, ...skipped(journal, journalAt(fork), journalAt(to))]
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
  finish('migrations', [
    ...unmigrated(schema, folder),
    ...rewritten(folder),
    ...unapproved(migrations, atBase('docs/decisions.md') ?? ''),
  ])
}
