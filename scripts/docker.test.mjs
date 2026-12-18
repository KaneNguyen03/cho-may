import { spawnSync } from 'node:child_process'
import { chmodSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterAll, expect, test } from 'vitest'

const script = fileURLToPath(new URL('./docker.sh', import.meta.url))
const bin = mkdtempSync(join(tmpdir(), 'docker-sh-'))

const fakes = {
  docker: '[ -n "${HAS_GROUP:-}" ] || { echo "permission denied" >&2; exit 13; }\nprintf "%s\\n" "$@"',
  getent: 'echo "docker:x:988:${MEMBERS:-}"',
  id: 'echo tester',
  sg: 'echo "through sg $1"\nHAS_GROUP=1 exec sh -c "$3"',
}
for (const [name, body] of Object.entries(fakes)) {
  writeFileSync(join(bin, name), `#!/bin/sh\n${body}\n`)
  chmodSync(join(bin, name), 0o755)
}

afterAll(() => {
  rmSync(bin, { recursive: true, force: true })
})

function docker(env, ...args) {
  return spawnSync(script, args, { encoding: 'utf8', env: { ...env, PATH: `${bin}:${process.env.PATH}` } })
}

const scripts = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')).scripts

test.each(Object.keys(scripts).filter((name) => scripts[name].includes('docker.sh compose')))(
  'npm run %s names its compose project, so the COMPOSE_PROJECT_NAME of another project cannot aim it elsewhere',
  (name) => {
    expect(scripts[name]).not.toMatch(/docker\.sh compose(?! -p cho-may-dev )/)
  },
)

test('calls docker directly when the session can reach it', () => {
  expect(docker({ HAS_GROUP: '1' }, 'compose', 'up').stdout).toBe('compose\nup\n')
})

test('falls back to the docker group when the session does not hold it, and keeps every argument whole', () => {
  const run = docker({ MEMBERS: 'someone,tester' }, 'exec', 'db', 'psql', '-c', "select 'it''s' as \"a b\"")
  expect(run.status).toBe(0)
  expect(run.stdout).toBe('through sg docker\nexec\ndb\npsql\n-c\nselect \'it\'\'s\' as "a b"\n')
})

test('lets docker give its own error when the user is not in the docker group', () => {
  const run = docker({ MEMBERS: 'someone' }, 'ps')
  expect(run.status).toBe(13)
  expect(run.stderr).toContain('permission denied')
})
