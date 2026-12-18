import { execFileSync, spawnSync } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterAll, beforeAll, expect, test } from 'vitest'

const script = fileURLToPath(new URL('./save-logs.sh', import.meta.url))
const sandbox = mkdtempSync(join(tmpdir(), 'save-logs-'))
const remote = join(sandbox, 'remote.git')
const clone = join(sandbox, 'clone')
const identity = ['-c', 'user.name=qa', '-c', 'user.email=qa@example.com', '-c', 'commit.gpgsign=false']

function git(directory, ...args) {
  return execFileSync('git', [...identity, ...args], { cwd: directory, encoding: 'utf8' }).trim()
}

const installed = spawnSync('gitleaks', ['version']).status === 0

function save(...args) {
  return saveWith({}, ...args)
}

function saveWith(env, ...args) {
  return spawnSync(script, args, {
    cwd: clone,
    encoding: 'utf8',
    env: {
      ...process.env,
      ...env,
      GIT_AUTHOR_NAME: 'qa',
      GIT_AUTHOR_EMAIL: 'qa@example.com',
      GIT_COMMITTER_NAME: 'qa',
      GIT_COMMITTER_EMAIL: 'qa@example.com',
    },
  })
}

beforeAll(() => {
  execFileSync('git', ['init', '--quiet', '--bare', '--initial-branch=main', remote])
  execFileSync('git', ['init', '--quiet', '--initial-branch=main', clone])
  git(clone, 'remote', 'add', 'origin', remote)
  writeFileSync(join(clone, 'app.txt'), 'the app\n')
  git(clone, 'add', 'app.txt')
  git(clone, 'commit', '--quiet', '--message', 'app')
  git(clone, 'push', '--quiet', 'origin', 'main')
  mkdirSync(join(clone, 'shots'))
  writeFileSync(join(clone, 'shots/phone.png'), 'not really a picture')
  writeFileSync(join(clone, 'live.log'), 'GET /healthz 200 ok\n')
})

afterAll(() => {
  rmSync(sandbox, { recursive: true, force: true })
})

test.skipIf(!installed)('the first save starts qa-logs as a branch that shares nothing with main', () => {
  const saved = save('pr-2/live-1', 'live.log', 'shots')
  expect(saved.stderr).toBe('')
  expect(saved.status).toBe(0)
  expect(git(remote, 'ls-tree', '-r', '--name-only', 'qa-logs').split('\n')).toEqual([
    'pr-2/live-1/live.log',
    'pr-2/live-1/shots/phone.png',
  ])
  expect(git(remote, 'show', 'qa-logs:pr-2/live-1/live.log')).toBe('GET /healthz 200 ok')
  expect(spawnSync('git', ['merge-base', 'main', 'qa-logs'], { cwd: remote }).status).toBe(1)
})

test.skipIf(!installed)('a later save adds a commit on top and keeps what was there', () => {
  const before = git(remote, 'rev-parse', 'qa-logs')
  expect(save('pr-2/review-1', 'live.log').status).toBe(0)
  expect(git(remote, 'rev-parse', 'qa-logs~1')).toBe(before)
  expect(git(remote, 'ls-tree', '-r', '--name-only', 'qa-logs').split('\n')).toHaveLength(3)
})

test.skipIf(!installed)('a folder that is already kept is never replaced', () => {
  const before = git(remote, 'rev-parse', 'qa-logs')
  const saved = save('pr-2/live-1', 'live.log')
  expect(saved.status).toBe(65)
  expect(saved.stderr).toContain('a kept log is never replaced')
  expect(git(remote, 'rev-parse', 'qa-logs')).toBe(before)
})

test.each([
  [['pr-2/live-2'], 64],
  [['../outside', 'live.log'], 64],
  [['pr-2/live-2', 'missing.log'], 66],
])('refuses the arguments %j with exit code %i', (args, status) => {
  expect(save(...args).status).toBe(status)
})

test.skipIf(!installed)('a log that holds a token is not saved', () => {
  const madeUp = randomBytes(64).toString('base64').replace(/[^A-Za-z0-9]/g, '').slice(0, 36)
  writeFileSync(join(clone, 'leaky.log'), `token = "${['ghp', madeUp].join('_')}"\n`)
  const saved = save('pr-2/live-3', 'leaky.log')
  expect(saved.status).toBe(65)
  expect(saved.stderr).toContain('seems to hold a secret')
  expect(git(remote, 'ls-tree', '-r', '--name-only', 'qa-logs')).not.toContain('live-3')
})

test('nothing is saved where the files cannot be checked for secrets', () => {
  const saved = saveWith({ GITLEAKS: 'gitleaks-that-is-not-installed' }, 'pr-2/live-4', 'live.log')
  expect(saved.status).toBe(69)
  expect(saved.stderr).toContain('cannot be checked for secrets')
  expect(spawnSync('git', ['ls-tree', '-r', '--name-only', 'qa-logs'], { cwd: remote, encoding: 'utf8' }).stdout).not.toContain(
    'live-4',
  )
})

test('saving leaves the checkout as it was', () => {
  expect(git(clone, 'status', '--porcelain', '--untracked-files=no')).toBe('')
  expect(git(clone, 'branch', '--show-current')).toBe('main')
  expect(git(clone, 'worktree', 'list').split('\n')).toHaveLength(1)
})
