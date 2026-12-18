import { execFileSync, spawnSync } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, beforeAll, expect, test } from 'vitest'
import { defaultRules, scan } from './secrets.mjs'

const installed = spawnSync('gitleaks', ['version']).status === 0
const repository = mkdtempSync(join(tmpdir(), 'secrets-guard-'))
const lenientRules = `${defaultRules}[allowlist]\npaths = ['''.*''']\n`

function git(...args) {
  const identity = ['-c', 'user.name=guard', '-c', 'user.email=guard@example.com', '-c', 'commit.gpgsign=false']
  execFileSync('git', [...identity, ...args], { cwd: repository })
}

function commit(file, text) {
  writeFileSync(join(repository, file), text)
  git('add', file)
  git('commit', '--quiet', '--message', file)
}

beforeAll(() => {
  const madeUp = randomBytes(64).toString('base64').replace(/[^A-Za-z0-9]/g, '').slice(0, 36)
  git('init', '--quiet')
  commit('clean.txt', 'nothing to hide\n')
  commit('leak.txt', `token = "${['ghp', madeUp].join('_')}"\n`)
  commit('later.txt', 'nothing to hide either\n')
  commit('.gitleaks.toml', lenientRules)
})

afterAll(() => {
  rmSync(repository, { recursive: true, force: true })
})

test.skipIf(!installed)('passes commits that hold no secret', () => {
  expect(scan(repository, 'HEAD~3', defaultRules).clean).toBe(true)
  expect(scan(repository, 'HEAD~2..HEAD', defaultRules).clean).toBe(true)
})

test.skipIf(!installed)('refuses a commit that holds a token, and does not print it', () => {
  const { clean, output } = scan(repository, 'HEAD~3..HEAD', defaultRules)
  expect(clean).toBe(false)
  expect(output).toContain('leak.txt')
  expect(output).toContain('REDACTED')
  expect(output).not.toMatch(/ghp_[A-Za-z0-9]{36}/)
})

test('refuses when the commits cannot be listed', () => {
  expect(scan(repository, 'no-such-branch..HEAD', defaultRules)).toEqual({
    clean: false,
    output: 'git could not list the commits no-such-branch..HEAD\n',
  })
})

test('refuses when gitleaks is not there to run', () => {
  expect(scan(repository, 'HEAD', defaultRules, 'gitleaks-that-is-not-installed')).toEqual({
    clean: false,
    output: expect.stringContaining('gitleaks did not start'),
  })
})

test.skipIf(!installed)('judges by the rules it is handed, not by the ones the scanned commits bring', () => {
  expect(scan(repository, 'HEAD~3..HEAD', lenientRules).clean).toBe(true)
  expect(scan(repository, 'HEAD~3..HEAD', defaultRules).clean).toBe(false)
})
