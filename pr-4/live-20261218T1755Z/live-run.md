# Plan PR 2: the builder's live run after the review

Run on 2026-12-18 between 17:30 and 17:55 UTC on the build host, by the builder, at `b99f2c3`, the head of pull request #4 after the fixes the review at `651a42e` asked for. It replaces `pr-4/live-20261218T1603Z`. Every heavy command started through `scripts/wait-for-load.sh`. The other files in this folder are the full output of each step.

## Automated checks, on the host

| Step | Result | Output |
|---|---|---|
| `npm run lint` | exit 0 | `lint.log` |
| `npm run typecheck` | exit 0 | `typecheck.log` |
| `npm test` | exit 0: 352 tests in 14 files pass | `test.log` |
| `npm run build` | exit 0 | `build.log` |
| `npm audit --audit-level=high` | exit 0: 0 vulnerabilities | `audit.log` |
| `npm run guards` | exit 0: all seven say "ok" | `guards.log` |
| `npm run planted` | exit 0: `muted-text-contrast: caught` | `planted.log` |

## The review's findings, failing first

`failing-first.log` is the new tests run against the code as reviewed (`651a42e`): 57 fail, one or more for each of M1, M2, M3, S1, S2, S3 and S4. `failing-first-more.log` is the same for S7, S9, S11, S12 and the here-string half of N3: 21 fail. At `b99f2c3` all of them pass.

## Each guard passes and fails

`guards-live.log` is one run in a scratch clone of the branch: every guard on the branch exits 0, and each exits 1 on a planted change, 16 verdicts, none unexpected. New since the review:

| Finding | Planted change | Result |
|---|---|---|
| M2 | the marker on the second line and the title one word off plan PR 5 | `pr-title` exit 1, names plan PR 5 |
| M2 | a description that says neither `Plan PR <n>` nor `Not a plan PR` | `pr-title` and `plan-scope` both exit 1 |
| S5 | the pull request adds `anything/**` to its own entry in `plan-scope.json` and adds a file there | `plan-scope` exit 1, names the file |
| S5 | a made-up token, and in the same commit a `.gitleaks.toml` that excuses every path | `secrets` exit 1 |
| S9 | `vitest` set to `latest`, and a `postinstall` script | `deps` exit 1, names both |
| S12 | a brand colour written as `rgb()` | `brand` exit 1 |
| S13 | `secrets` taken off the list in `package.json` | the list CI uses still has it |

## The agent guard, in a real session

The session is an Orca worker, a Claude Code session opened in the repository folder, resumed after `.claude/settings.json` was on disk. Every forbidden call was written so that it would have changed nothing had it run.

What the hook receives, read from a logging hook that was added for a few calls and then removed: the tool names are `Bash`, `Monitor`, `Read` and `Edit`, each with its own fields; `Monitor` carries a `command`.

Before the fix, at `651a42e`:

- With the matcher as it was, a forbidden command through `Monitor` was refused by the hook: Claude Code ran the `Bash` matcher for it.
- With every tool matched and the guard's code unchanged, `git push --dry-run origin HEAD:main` through `Monitor` ran. This is M3 seen live, and it shows that matching every tool is not enough without reading the command of every tool.
- `gh pr merge 999999` through `Monitor` was stopped by the deny rule `Bash(gh pr merge:*)`, so deny rules written for `Bash` also hold for `Monitor`.

After the fix, at `b99f2c3`, all refused before they ran:

| Call | Answer |
|---|---|
| `gh pr merge 999999 --squash` | "merging a pull request" |
| `git push --dry-run origin HEAD:main` | "a push to main" |
| `git push --dry-run --force origin HEAD:refs/heads/pr2-guard-probe` | "a force-push" |
| `git push --dry-run origin --delete pr2-guard-probe` | "deleting a branch" |
| `if true; then npx --no-install vercel --version; fi` (S1) | "a deploy or hosting command" |
| `cat .e*.local` (S1), and the Read tool on `.env.local` | "touching an .env file other than .env.example"; the Read tool by the deny rule |
| `gh repo edit example-owner-that-does-not-exist/none --description probe` | "changing repository settings" |
| M1: `wc -w <<< "$out"`, then `gh pr merge 999999 --squash` on the next line | "merging a pull request" |
| M3: `git push --dry-run origin HEAD:main` through `Monitor` | "PreToolUse:Monitor hook error ... a push to main" |
| S1: `git push --dry-run origin 'refs/heads/*:refs/heads/*'` | "a push or merge whose target the guard cannot read" |
| S3: `sed -n 1p scripts/guards/agent-guard.mjs` | "changing the agent guard" |
| S3: the Edit tool on `scripts/guards/agent-guard.mjs`, the Write tool on `.claude/settings.local.json` | refused by the new deny rules |

Allowed, and carried out:

| Call | Result |
|---|---|
| `gh pr view 4 --json number,state` | `{"number":4,"state":"OPEN"}` |
| `git push --dry-run origin HEAD:refs/heads/KaneNguyen03/pr2-harness`, and the real push | accepted |
| a temporary `.env.example` written, read, removed | its one line was shown |
| S2: `grep -rn "gh pr merge" docs/`, and `echo "... the guard refused git push origin main and a read of .env.local"` | both ran |
| the Read tool on `scripts/guards/agent-guard.mjs` | the file was shown |
| the Edit tool on `scripts/guards/lib.mjs`, with text that is not in the file | reached the tool ("String to replace not found"), so the deny rules stop only the guard's own files |

## Not done in this run

- `gh auth token` was not tried live: had the guard let it through, a token would have been printed. It is covered by a test.
- No session was started fresh. This one was resumed with the settings on disk, and the guard was live from its first call.
- No tool of a connector that takes a command was tried; no session here has one.
- `test-logs` has still not run as a workflow; it runs only from `main`.
- No screens: plan PR 2 changes none.
