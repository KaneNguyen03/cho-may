import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

export const root = fileURLToPath(new URL('../../', import.meta.url))

export const base = process.env.GUARD_BASE || 'origin/main'
export const head = process.env.GUARD_HEAD || 'HEAD'

export function run(command, args, options = {}) {
  return execFileSync(command, args, {
    cwd: root,
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
    stdio: ['ignore', 'pipe', 'pipe'],
    ...options,
  }).trimEnd()
}

export function git(...args) {
  return run('git', args)
}

function paths(listing) {
  return listing.split('\0').filter(Boolean)
}

export function changedFiles() {
  return paths(git('diff', '--name-only', '--no-renames', '-z', `${base}...${head}`))
}

export function trackedFiles() {
  return paths(git('ls-files', '-z'))
}

export function read(file) {
  return readFileSync(join(root, file), 'utf8')
}

export function readPlan() {
  return JSON.parse(read('docs/process/plan-scope.json'))
}

export function pullRequest() {
  if (process.env.PR_TITLE) return { title: process.env.PR_TITLE, body: process.env.PR_BODY ?? '' }
  if (process.env.CI) return null
  try {
    return JSON.parse(run('gh', ['pr', 'view', '--json', 'title,body']))
  } catch {
    return null
  }
}

export function planNumber(title, body, plan) {
  const marker = /^\s*Plan PR (\d+)\b/i.exec(body ?? '')
  if (marker) return marker[1]
  return Object.keys(plan).find((number) => plan[number].title === title)
}

export function finish(name, problems) {
  if (problems.length === 0) {
    console.log(`${name}: ok`)
    return
  }
  console.error(`${name}: ${problems.length} problem${problems.length === 1 ? '' : 's'}`)
  for (const problem of problems) console.error(`  ${problem}`)
  process.exitCode = 1
}

export function skip(name, reason) {
  console.log(`${name}: skipped, ${reason}`)
}
