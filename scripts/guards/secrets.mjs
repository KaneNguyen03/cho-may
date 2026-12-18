import { spawnSync } from 'node:child_process'
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { atBase, base, finish, head, isMain, root } from './lib.mjs'

export const defaultRules = '[extend]\nuseDefault = true\n'

export function scan(repository, commits, rules, gitleaks = 'gitleaks') {
  const listed = spawnSync('git', ['-C', repository, 'rev-list', '--count', ...commits.split(' ')])
  if (listed.status !== 0) return { clean: false, output: `git could not list the commits ${commits}\n` }
  const config = join(mkdtempSync(join(tmpdir(), 'secrets-rules-')), 'gitleaks.toml')
  writeFileSync(config, rules)
  const result = spawnSync(
    gitleaks,
    ['git', '--no-banner', '--redact', '--verbose', '--config', config, `--log-opts=${commits}`, repository],
    { encoding: 'utf8' },
  )
  if (result.error) return { clean: false, output: `gitleaks did not start: ${result.error.message}\n` }
  return { clean: result.status === 0, output: result.stdout + result.stderr }
}

if (isMain(import.meta)) {
  const commits = `${base}..${head}`
  const { clean, output } = scan(root, commits, atBase('.gitleaks.toml') ?? defaultRules)
  process.stdout.write(output)
  finish('secrets', clean ? [] : [`gitleaks found a secret in ${commits}, or could not scan it`])
}
