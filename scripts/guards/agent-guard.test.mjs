import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { expect, test } from 'vitest'
import { refusal } from './agent-guard.mjs'
import { commands } from './shell-words.mjs'

const onFeature = () => 'pr2-harness'
const onMain = () => 'main'
const bash = (command, branchOf = onFeature) =>
  refusal({ tool_name: 'Bash', tool_input: { command }, cwd: '/repo' }, branchOf)

test.each([
  ['a && b; c | d', [['a'], ['b'], ['c'], ['d']]],
  [`git commit -m "one two" 'three four'`, [['git', 'commit', '-m', 'one two', 'three four']]],
  ['echo "$(gh pr merge 3)" `vercel`', [['gh', 'pr', 'merge', '3'], ['vercel'], ['echo', '$()', '$()']]],
  ["cat <<'EOF' > notes.txt\ngh pr merge 3\nEOF\nls", [['cat', 'notes.txt'], ['ls']]],
  ['ls # gh pr merge 3', [['ls']]],
  ['cat<.env.local', [['cat', '.env.local']]],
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
])('refuses the tool call %s %j', (tool_name, tool_input) => {
  expect(refusal({ tool_name, tool_input })).not.toBeNull()
})

test.each([
  ['Read', { file_path: '/repo/.env.example' }],
  ['Read', { file_path: '/repo/src/environment.ts' }],
  ['Write', { file_path: '/repo/.env.local' }],
  ['mcp__github__get_pull_request', {}],
  ['mcp__github__push_files', { branch: 'pr2-harness' }],
])('allows the tool call %s %j', (tool_name, tool_input) => {
  expect(refusal({ tool_name, tool_input })).toBeNull()
})

test.each([
  [{ tool_name: 'Bash', tool_input: { command: 'gh pr merge 3' } }, 2, 'Agent guard: refused'],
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
