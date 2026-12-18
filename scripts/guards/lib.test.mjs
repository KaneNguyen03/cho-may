import { execFileSync } from 'node:child_process'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, beforeAll, expect, test } from 'vitest'
import { atBase, planEntry } from './lib.mjs'

const repository = mkdtempSync(join(tmpdir(), 'guards-lib-'))
const identity = ['-c', 'user.name=guard', '-c', 'user.email=guard@example.com', '-c', 'commit.gpgsign=false']
const plan = { 3: { title: 'feat(db): tables' } }

beforeAll(() => {
  execFileSync('git', ['init', '--quiet'], { cwd: repository })
  writeFileSync(join(repository, 'rules.json'), '{"allowed":["src/a.ts"]}\n')
  execFileSync('git', ['add', 'rules.json'], { cwd: repository })
  execFileSync('git', [...identity, 'commit', '--quiet', '--message', 'the rules on main'], { cwd: repository })
  writeFileSync(join(repository, 'rules.json'), '{"allowed":["src/a.ts","anything/**"]}\n')
  execFileSync('git', [...identity, 'commit', '--quiet', '--all', '--message', 'the pull request widens them'], {
    cwd: repository,
  })
})

afterAll(() => {
  rmSync(repository, { recursive: true, force: true })
})

test('reads a rule file as the base commit has it, not as the pull request left it', () => {
  expect(atBase('rules.json', { repository, commit: 'HEAD~1' })).toBe('{"allowed":["src/a.ts"]}')
})

test('answers null for a file the base commit does not have', () => {
  expect(atBase('new-rules.json', { repository, commit: 'HEAD~1' })).toBeNull()
})

test.each([
  ['Plan PR 3', { number: '3', entry: plan[3] }],
  ['Intro.\r\n  plan pr 3: the tables', { number: '3', entry: plan[3] }],
  ['Not a plan PR', {}],
  ['Plan PR 4', { problem: 'the plan has no PR 4' }],
])('reads the description %j', (body, expected) => {
  expect(planEntry('fix: a typo', body, plan)).toEqual(expected)
})
