import { execFileSync } from 'node:child_process'
import { readFileSync, realpathSync } from 'node:fs'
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

export function atBase(file, { repository = root, commit = base } = {}) {
  try {
    return run('git', ['show', `${commit}:${file}`], { cwd: repository })
  } catch {
    return null
  }
}

export function readPlan() {
  return JSON.parse(atBase('docs/process/plan-scope.json') ?? read('docs/process/plan-scope.json'))
}

export function isMain(meta) {
  return meta.main ?? realpathSync(process.argv[1]) === fileURLToPath(meta.url)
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

export function planEntry(title, body, plan) {
  const marked = /^[ \t]*Plan PR (\d+)\b/im.exec(body ?? '')?.[1]
  const number = marked ?? Object.keys(plan).find((candidate) => plan[candidate].title === title)
  if (number !== undefined)
    return plan[number] ? { number, entry: plan[number] } : { problem: `the plan has no PR ${number}` }
  if (/^[ \t]*Not a plan PR\b/im.test(body ?? '')) return {}
  return { problem: 'the description has no line that starts "Plan PR <n>", and none that starts "Not a plan PR"' }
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
