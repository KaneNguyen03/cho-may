import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { expect, test } from 'vitest'

const script = fileURLToPath(new URL('./wait-for-load.sh', import.meta.url))

function wait(env, ...command) {
  return spawnSync(script, command, { encoding: 'utf8', timeout: 1500, env: { ...process.env, ...env } })
}

test('runs the command at the lowest priority once the load is under the limit', () => {
  const run = wait({ MAX_LOAD: '100000' }, 'nice')
  expect(run.status).toBe(0)
  expect(run.stdout.trim()).toBe('19')
})

test('passes the arguments and the exit code of the command through', () => {
  expect(wait({ MAX_LOAD: '100000' }, 'sh', '-c', 'exit 7').status).toBe(7)
})

test('with no command, only waits', () => {
  expect(wait({ MAX_LOAD: '100000' })).toMatchObject({ status: 0, stdout: '' })
})

test('keeps waiting, and says why, while the load is above the limit', () => {
  const run = wait({ MAX_LOAD: '-1', LOAD_POLL_SECONDS: '0.2' }, 'echo', 'started')
  expect(run.error?.code).toBe('ETIMEDOUT')
  expect(run.stdout).toBe('')
  expect(run.stderr).toContain('above -1; waiting')
})
