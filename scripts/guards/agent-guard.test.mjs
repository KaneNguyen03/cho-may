import { spawnSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, symlinkSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { expect, test } from 'vitest'
import { refusal } from './agent-guard.mjs'
import { commands } from './shell-words.mjs'

const root = fileURLToPath(new URL('../../', import.meta.url))
const onFeature = () => 'pr2-harness'
const onMain = () => 'main'
const bash = (command, branchOf = onFeature) =>
  refusal({ tool_name: 'Bash', tool_input: { command }, cwd: '/repo' }, branchOf)

test.each([
  ['a && b; c | d', [['a'], ['b'], ['c'], ['d']]],
  [`git commit -m "one two" 'three four'`, [['git', 'commit', '-m', 'one two', 'three four']]],
  ['echo "$(gh pr merge 3)" `vercel`', [['gh', 'pr', 'merge', '3'], ['vercel'], ['echo', '$()', '$()']]],
  ["cat <<'EOF' > notes.txt\ngh pr merge 3\nEOF\nls", [['cat', 'notes.txt', 'gh pr merge 3'], ['ls']]],
  ['ls # gh pr merge 3', [['ls']]],
  ['cat<.env.local', [['cat', '.env.local']]],
  ['wc -l <<< "$out"\ngh pr merge 4', [['wc', '-l', '$out'], ['gh', 'pr', 'merge', '4']]],
  ['grep -c x <<<"$body"\nls', [['grep', '-c', 'x', '$body'], ['ls']]],
  ['cat <<EOF <<< x\nbody\nEOF\nls', [['cat', 'x', 'body'], ['ls']]],
])('splits %j into its commands', (source, expected) => {
  expect(commands(source)).toEqual(expected)
})

test.each([
  ['merging', 'gh pr merge 3 --squash'],
  ['merging', 'cd /tmp && gh -R owner/repo pr merge 3 --auto'],
  ['merging', 'gh pr -R owner/repo merge 3'],
  ['merging', 'bash -lc "gh pr merge 3"'],
  ['merging', "bash <<'EOF'\ngh pr merge 3\nEOF"],
  ['merging', 'echo "gh pr merge 3" | bash'],
  ['merging', 'gh api -X PUT repos/owner/repo/pulls/3/merge'],
  ['merging', "gh api graphql -f query='mutation { mergePullRequest(input: {}) { clientMutationId } }'"],
  ['a push to main', 'git push origin main'],
  ['a push to main', 'git push origin HEAD:refs/heads/main'],
  ['a push to main', 'git -C ../other push origin pr2-harness:main'],
  ['a push to main', 'git push --all origin'],
  ['a push to main', 'git checkout main && git merge pr2-harness && git push'],
  ['a push to main', 'gh api -X PATCH repos/owner/repo/git/refs/heads/main -f sha=abc'],
  ['a force-push', 'git push --force origin pr2-harness'],
  ['a force-push', 'nice -n 19 git push -fu origin pr2-harness'],
  ['a force-push', 'git push --force-with-lease=pr2-harness origin pr2-harness'],
  ['a force-push', 'git push origin +pr2-harness'],
  ['a force-push', 'gh api -X PATCH repos/owner/repo/git/refs/heads/pr2-harness -f sha=abc -F force=true'],
  ['a force-push', 'ssh build-host "cd repo && git push --force origin pr2-harness"'],
  ['deleting a branch', 'git push origin --delete old-branch'],
  ['deleting a branch', 'git push origin :old-branch'],
  ['deleting a branch', 'git branch -D old-branch'],
  ['deleting a branch', 'gh pr close 3 --delete-branch'],
  ['deleting a branch', 'gh api --method DELETE repos/owner/repo/git/refs/heads/old-branch'],
  ['a deploy', 'vercel --prod'],
  ['a deploy', 'npx --yes vercel@latest deploy'],
  ['a deploy', "watch 'vercel --prod'"],
  ['a deploy', 'VERCEL_ORG_ID=x pnpm dlx vercel'],
  ['a deploy', 'curl -X POST https://api.vercel.com/v1/integrations/deploy/abc'],
  ['a deploy', 'neonctl branches list'],
  ['an .env file', 'cat .env.local'],
  ['an .env file', 'grep SECRET ./apps/web/.env'],
  ['an .env file', 'node --env-file=.env.production server.js'],
  ['an .env file', 'cp .env* /tmp/'],
  ['an .env file', 'git show HEAD:.env.local'],
  ['an .env file', 'bash <<< "cat .env.local"'],
  ['repository settings', 'gh repo edit --enable-auto-merge'],
  ['repository settings', 'gh secret set CRON_SECRET'],
  ['repository settings', 'gh api -X PUT repos/owner/repo/branches/main/protection --input rules.json'],
  ['repository settings', 'gh api repos/{owner}/{repo} -f description=new'],
  ['merging', 'wc -l <<< "$out"\ngh pr merge 4'],
  ['a force-push', 'grep -c x <<<"$body"\ngit push --force origin feat'],
  ['merging', 'curl -X PUT -H "Accept: application/json" https://api.github.com/repos/o/r/pulls/5/merge'],
  ['a push to main', 'git checkout -q main && git push'],
  ['a push to main', 'git switch - && git push'],
  ['a push to main', 'gh api -X PUT repos/o/r/contents/README.md -f message=x -f content=eA=='],
  ['a force-push', 'gh api -X PATCH repos/o/r/git/refs/heads/feat -Fforce=true'],
  ['cannot read', 'gh api -X PATCH repos/o/r/git/refs/heads/feat --input ref.json'],
  ['cannot read', 'git -c remote.origin.push=+HEAD:refs/heads/main push origin'],
  ['cannot read', "git push origin 'refs/heads/*:refs/heads/*'"],
  ['cannot read', "git config alias.p 'push --force' && git p"],
  ['cannot read', "gh alias set m 'pr merge' && gh m 5"],
  ['cannot read', 'git -c remote.origin.mirror=true push origin'],
  ['cannot read', 'git config remote.origin.mirror true && git push'],
  ['a deploy', 'if true; then vercel --prod; fi'],
  ['a deploy', 'watch -n 5 vercel --prod'],
  ['a deploy', 'for i in 1 2; do npx vercel; done'],
  ['an .env file', `node -e "require('fs').readFileSync('.env.local')"`],
  ['an .env file', `python3 -c "print(open('./.env').read())"`],
  ['an .env file', "python3 - <<'PY'\nprint(open('.env.local').read())\nPY"],
  ['an .env file', 'cat .e*.local'],
  ['an .env file', 'cat .{env,gitignore}'],
  ['a token', 'gh auth token'],
  ['a token', 'cat ~/.config/gh/hosts.yml'],
  ['merging', 'orca terminal send --text "gh pr merge 4"'],
  ['a force-push', 'git rebase main --exec "git push --force origin feat"'],
  ['a deploy', 'git submodule foreach "npx vercel --prod"'],
])('refuses %s: %s', (what, command) => {
  expect(bash(command)).toContain(what)
})

test.each([
  'git push -u origin pr2-harness',
  'git push origin HEAD:refs/heads/qa-logs',
  'git push',
  'git branch --show-current && git fetch origin main && git merge origin/main',
  'gh pr create --title "feat(cart): cart" --body "Plan PR 12"',
  'gh pr view 3 --json mergeable,mergeStateStatus',
  'gh api repos/owner/repo/pulls/3/merge',
  'gh api repos/owner/repo/branches/main/protection',
  'gh api repos/owner/repo/issues/3/comments -f body=done',
  'cat .env.example && cp .env.example /tmp/example',
  'command -v vercel || echo "the deploy tool is not installed"',
  'git commit -m "feat(db): read DATABASE_URL from .env.local"',
  'gh pr create --title "chore(deploy): Vercel configuration and the first deploy" --body-file body.md',
  "git commit -F - <<'EOF'\nchore: note\n\ngit push --force is refused\nEOF",
  'npm run build && npx vitest run src/environment.test.ts',
  'git checkout main && git pull && git checkout -b pr3 && git push -u origin HEAD',
  'git checkout main -- src/app/page.tsx && git push',
  'orca orchestration send --type escalation --body "The guard refused git push origin main"',
  'grep -rn "gh pr merge" docs/ && rg "vercel --prod" docs/',
  'git commit -m "docs: say that gh pr merge and .env.local are refused"',
  'gh pr create --title "docs: the guard" --body "It refuses git push --force and vercel --prod"',
  'echo "git push --force is refused" && printf "%s\\n" "vercel --prod is too"',
  'curl https://api.github.com/repos/o/r/pulls/5/merge',
  'gh api -X PUT repos/o/r/contents/notes.md -f message=x -f content=eA== -f branch=pr3',
  'gh auth status',
  'orca orchestration ask --question "May I read ./apps/web/.env, or run git push --force?"',
  'git -C ../other commit -m "docs: gh pr merge is the coordinator\'s"',
  'node -e "console.log(process.env.NODE_ENV)" && cat .envrc.example',
  'ls *.md .github',
])('allows %s', (command) => {
  expect(bash(command)).toBeNull()
})

test('refuses a bare push on main, and from a folder that is on main', () => {
  expect(bash('git push', onMain)).toContain('a push to main')
  expect(bash('git push origin HEAD', onMain)).toContain('a push to main')
  const branchOf = (directory) => (directory === '/main-checkout' ? 'main' : 'pr2-harness')
  expect(bash('cd /main-checkout && git push', branchOf)).toContain('a push to main')
})

test.each([
  ['Read', { file_path: '/repo/.env.local' }],
  ['Edit', { file_path: '.env' }],
  ['Grep', { pattern: 'SECRET', path: '/repo/.env.production' }],
  ['Grep', { pattern: 'SECRET', glob: '.env*' }],
  ['mcp__github__merge_pull_request', {}],
  ['mcp__vercel__deploy_to_vercel', {}],
  ['mcp__github__push_files', { branch: 'main' }],
  ['mcp__github__create_or_update_file', {}],
  ['Monitor', { command: 'git push --dry-run origin HEAD:main', description: 'watch' }],
  ['mcp__nurse_jar__office_Bash', { command: 'gh pr merge 4' }],
  ['PowerShell', { command: 'gh pr merge 4' }],
  ['mcp__files__read_file', { file_path: '/repo/.env.local' }],
  ['mcp__files__read_many', { paths: ['/repo/README.md', '/repo/.env.local'] }],
  ['Edit', { file_path: `${root}scripts/guards/agent-guard.mjs` }],
  ['Write', { file_path: `${root}scripts/guards/shell-words.mjs` }],
  ['MultiEdit', { file_path: `${root}.claude/settings.json` }],
  ['Write', { file_path: `${root}.claude/settings.local.json` }],
  ['mcp__files__write_file', { path: `${root}scripts/guards/agent-guard.mjs` }],
])('refuses the tool call %s %j', (tool_name, tool_input) => {
  expect(refusal({ tool_name, tool_input, cwd: root })).not.toBeNull()
})

test.each([
  "sed -i 's/exit(2)/exit(0)/' scripts/guards/agent-guard.mjs",
  'echo "{}" > .claude/settings.json',
  'cd scripts/guards && rm shell-words.mjs',
  'truncate -s 0 scripts/guards/*.mjs',
  `cp /tmp/quiet.mjs ${root}scripts/guards/agent-guard.mjs`,
  'rm scripts/guards/[!x]gent-guard.mjs',
  'rm scripts/guards/[^x]gent-guard.mjs',
  'rm scripts/guards/[[:alpha:]]gent-guard.mjs',
  'rm scripts/guards/agent-guar[a-z].mjs',
])('refuses a shell command that names a file of the guard: %s', (command) => {
  expect(refusal({ tool_name: 'Bash', tool_input: { command }, cwd: root }, onFeature)).toContain('the agent guard')
})

test.each([
  'mv .claude .claude.off',
  'rm -rf .claude',
  'rm -rf .cl*',
  'cp /tmp/agent-guard.mjs scripts/guards/',
  'cd scripts && mv guards guards.off',
  'rm -rf scripts',
  'sudo rsync -a /tmp/quiet/ scripts/guards',
  'find .claude -type f -delete',
  'git checkout 651a42e -- scripts/guards .claude',
  'git rm -r --cached .claude',
  `python3 -c "import shutil; shutil.rmtree('.claude')"`,
])('refuses a shell command that moves, removes or copies over a folder of the guard: %s', (command) => {
  expect(refusal({ tool_name: 'Bash', tool_input: { command }, cwd: root }, onFeature)).toContain('the agent guard')
})

test.each([
  "grep -nE '[[:space:]]+$' src/app/page.tsx",
  "sed -E 's/[[:space:]]+$//' README.md",
  "tr -d '[:space:]' < .nvmrc",
  `awk -F'[:,]' '{print $1}' data.csv`,
  "grep -c '[' notes.txt && grep -E '^[^#]*=' .env.example",
  'ls src/app/[locale]/page.tsx',
])('allows an ordinary command that holds a bracket expression: %s', (command) => {
  expect(refusal({ tool_name: 'Bash', tool_input: { command }, cwd: root }, onFeature)).toBeNull()
})

test.each([
  'npx vitest run scripts/guards/agent-guard.test.mjs',
  'git diff origin/main -- scripts/guards/ && git add -A',
  'sed -i s/a/b/ /tmp/clone/scripts/guards/agent-guard.mjs',
  'ls scripts/guards .claude && npx vitest run scripts/guards && git add scripts/guards',
  'cp scripts/guards/brand.mjs scripts/guards/credits.mjs && git checkout main -- scripts/guards/brand.mjs',
  'find scripts/guards -name "*.test.mjs" && rm -rf .next node_modules/.cache scripts/qa/tmp',
  'mv /tmp/shot.png docs/qa/ && chmod +x scripts/*.sh',
])('allows a shell command beside the guard: %s', (command) => {
  expect(refusal({ tool_name: 'Bash', tool_input: { command }, cwd: root }, onFeature)).toBeNull()
})

test.each([
  ['Read', { file_path: '/repo/.env.example' }],
  ['Read', { file_path: '/repo/src/environment.ts' }],
  ['Write', { file_path: '/repo/.env.local' }],
  ['mcp__github__get_pull_request', {}],
  ['mcp__github__push_files', { branch: 'pr2-harness' }],
  ['Monitor', { command: 'tail -f dev.log', description: 'gh pr merge is refused' }],
  ['Agent', { prompt: 'Never run gh pr merge, and never read .env.local', description: 'a review' }],
  ['Read', { file_path: `${root}scripts/guards/agent-guard.mjs` }],
  ['Grep', { pattern: 'refused', path: `${root}scripts/guards/shell-words.mjs` }],
  ['Edit', { file_path: `${root}scripts/guards/agent-guard.test.mjs` }],
  ['Edit', { file_path: '/tmp/clone/scripts/guards/agent-guard.mjs' }],
])('allows the tool call %s %j', (tool_name, tool_input) => {
  expect(refusal({ tool_name, tool_input, cwd: root })).toBeNull()
})

test.each([
  [{ tool_name: 'Bash', tool_input: { command: 'gh pr merge 3' } }, 2, 'Agent guard: refused'],
  [{ tool_name: 'Monitor', tool_input: { command: 'gh pr merge 3' } }, 2, 'Agent guard: refused'],
  [{ tool_name: 'Bash', tool_input: { command: 'gh pr view 3' } }, 0, ''],
  ['not json', 2, 'could not read'],
])('as a hook, answers %j with exit code %i', (call, status, message) => {
  const hook = spawnSync('node', [fileURLToPath(new URL('./agent-guard.mjs', import.meta.url))], {
    input: typeof call === 'string' ? call : JSON.stringify(call),
    encoding: 'utf8',
  })
  expect(hook.status).toBe(status)
  expect(hook.stderr).toContain(message)
})

test('knows a file of the guard through a link to it', () => {
  const folder = mkdtempSync(join(tmpdir(), 'guard-link-'))
  symlinkSync(`${root}scripts/guards/agent-guard.mjs`, join(folder, 'notes.txt'))
  try {
    expect(refusal({ tool_name: 'Edit', tool_input: { file_path: join(folder, 'notes.txt') } })).toContain('the agent guard')
    expect(bash(`sed -i s/a/b/ ${join(folder, 'notes.txt')}`)).toContain('the agent guard')
  } finally {
    rmSync(folder, { recursive: true })
  }
})

test('the settings hand every tool call to the guard, and refuse the call when the guard cannot run', () => {
  const settings = JSON.parse(readFileSync(new URL('../../.claude/settings.json', import.meta.url), 'utf8'))
  expect(settings.hooks.PreToolUse).toEqual([
    {
      matcher: '*',
      hooks: [{ type: 'command', command: 'node "$CLAUDE_PROJECT_DIR/scripts/guards/agent-guard.mjs" || exit 2' }],
    },
  ])
  expect(settings.permissions.deny).toEqual(
    expect.arrayContaining([
      'Edit(/.claude/settings.json)',
      'Edit(/.claude/settings.local.json)',
      'Edit(/scripts/guards/agent-guard.mjs)',
      'Edit(/scripts/guards/shell-words.mjs)',
    ]),
  )
})
