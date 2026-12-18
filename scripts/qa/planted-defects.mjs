import { execFileSync, spawnSync } from 'node:child_process'
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, symlinkSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

function passes(check, directory) {
  return spawnSync(check[0], check.slice(1), { cwd: directory, stdio: 'ignore' }).status === 0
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
    if (!passes(check, copy)) return 'the check fails before the defect is planted'
    try {
      git(copy, 'apply', join(folder, 'defect.patch'))
    } catch {
      return 'the patch no longer applies'
    }
    return passes(check, copy) ? 'the defect survives the check' : null
  } finally {
    git(repository, 'worktree', 'remove', '--force', copy)
    rmSync(copy, { recursive: true, force: true })
  }
}

if (import.meta.main) {
  const repository = fileURLToPath(new URL('../../', import.meta.url))
  const problems = names(repository).map((name) => {
    const problem = plant(name, repository)
    console.log(`${name}: ${problem ?? 'caught'}`)
    return problem
  })
  if (problems.length === 0) console.error('planted-defects: no case found')
  if (problems.length === 0 || problems.some(Boolean)) process.exitCode = 1
}
