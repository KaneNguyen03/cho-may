import { execFileSync, spawnSync } from 'node:child_process'
import { existsSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, symlinkSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

function run(check, directory) {
  const { status, stdout, stderr } = spawnSync(check[0], check.slice(1), { cwd: directory, encoding: 'utf8' })
  return { passed: status === 0, output: `${stdout}${stderr}` }
}

export function names(repository) {
  return readdirSync(join(repository, 'evals/planted'), { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
}

export function plant(name, repository) {
  const folder = join(repository, 'evals/planted', name)
  const { check } = JSON.parse(readFileSync(join(folder, 'case.json'), 'utf8'))
  const copy = mkdtempSync(join(tmpdir(), 'planted-'))
  const git = (directory, ...args) => execFileSync('git', args, { cwd: directory, stdio: 'pipe' })
  git(repository, 'worktree', 'add', '--detach', copy, 'HEAD')
  try {
    if (existsSync(join(repository, 'node_modules')))
      symlinkSync(join(repository, 'node_modules'), join(copy, 'node_modules'))
    const before = run(check, copy)
    if (!before.passed) return { problem: 'the check fails before the defect is planted', output: before.output }
    try {
      git(copy, 'apply', join(folder, 'defect.patch'))
    } catch (error) {
      return { problem: 'the patch no longer applies', output: String(error.stderr) }
    }
    const after = run(check, copy)
    return after.passed ? { problem: 'the defect survives the check', output: after.output } : null
  } finally {
    git(repository, 'worktree', 'remove', '--force', copy)
    rmSync(copy, { recursive: true, force: true })
  }
}

if (import.meta.main ?? realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const repository = fileURLToPath(new URL('../../', import.meta.url))
  const problems = names(repository).map((name) => {
    const found = plant(name, repository)
    console.log(`${name}: ${found?.problem ?? 'caught'}`)
    if (found) console.log(found.output.replace(/^/gm, '    '))
    return found
  })
  if (problems.length === 0) console.error('planted-defects: no case found')
  if (problems.length === 0 || problems.some(Boolean)) process.exitCode = 1
}
