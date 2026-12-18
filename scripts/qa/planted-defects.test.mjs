import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, beforeAll, expect, test } from 'vitest'
import { names, plant } from './planted-defects.mjs'

const repository = mkdtempSync(join(tmpdir(), 'planted-runner-'))
const identity = ['-c', 'user.name=qa', '-c', 'user.email=qa@example.com', '-c', 'commit.gpgsign=false']
const ruleHolds = ['grep', '--quiet', 'limit = 10', 'rule.txt']

function patch(file, before, after) {
  return `--- a/${file}\n+++ b/${file}\n@@ -1 +1 @@\n-${before}\n+${after}\n`
}

function addCase(name, check, defect) {
  const folder = join(repository, 'evals/planted', name)
  mkdirSync(folder, { recursive: true })
  writeFileSync(join(folder, 'case.json'), JSON.stringify({ rule: name, check }))
  writeFileSync(join(folder, 'defect.patch'), defect)
}

beforeAll(() => {
  writeFileSync(join(repository, 'rule.txt'), 'limit = 10\n')
  writeFileSync(join(repository, 'other.txt'), 'colour = pine\n')
  addCase('caught', ruleHolds, patch('rule.txt', 'limit = 10', 'limit = 11'))
  addCase('survives', ruleHolds, patch('other.txt', 'colour = pine', 'colour = ochre'))
  addCase('stale', ruleHolds, patch('rule.txt', 'limit = 9', 'limit = 11'))
  addCase('broken-check', ['sh', '-c', 'echo the limit is not 12; exit 1'], patch('rule.txt', 'limit = 10', 'limit = 11'))
  execFileSync('git', ['init', '--quiet'], { cwd: repository })
  execFileSync('git', ['add', '--all'], { cwd: repository })
  execFileSync('git', [...identity, 'commit', '--quiet', '--message', 'cases'], { cwd: repository })
})

afterAll(() => {
  rmSync(repository, { recursive: true, force: true })
})

test('lists one case per folder', () => {
  expect(names(repository).sort()).toEqual(['broken-check', 'caught', 'stale', 'survives'])
})

test.each([
  ['caught', null],
  ['survives', 'the defect survives the check'],
  ['stale', 'the patch no longer applies'],
  ['broken-check', 'the check fails before the defect is planted'],
])('the case "%s" gives %j', (name, problem) => {
  expect(plant(name, repository)?.problem ?? null).toBe(problem)
})

test('a case that is not caught comes with the output of its check', () => {
  expect(plant('broken-check', repository).output).toBe('the limit is not 12\n')
  expect(plant('stale', repository).output).toContain('patch failed')
})

test('planting leaves the repository as it was', () => {
  const git = (...args) => execFileSync('git', args, { cwd: repository, encoding: 'utf8' }).trim()
  expect(git('status', '--porcelain')).toBe('')
  expect(git('worktree', 'list').split('\n')).toHaveLength(1)
})
