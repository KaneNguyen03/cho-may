# Plan PR 2: the builder's live run

Run on 2026-12-18 between 15:58 and 16:02 UTC on the build host, by the builder, at `651a42e`, the head of pull request #4. It replaces the record in `pr-4/live-20261218T1556Z`, made at earlier commits of the same branch. Every heavy command started through `scripts/wait-for-load.sh` (1-minute load at or below 4, lowest priority). The other files in this folder are the full output of each step.

## Automated checks, on the host

| Step | Result | Output |
|---|---|---|
| `npm run lint` | exit 0 | `lint.log` (empty: ESLint prints nothing when it finds nothing) |
| `npm run typecheck` | exit 0 | `typecheck.log` |
| `npm test` | exit 0: 232 tests in 12 files pass | `test.log` |
| `npm run build` | exit 0 | `build.log` |
| `npm audit --audit-level=high` | exit 0: 0 vulnerabilities | `audit.log` |
| `npm run guards` | exit 0: all seven say "ok" | first part of `guards-live.log` |
| `npm run planted` | exit 0: `muted-text-contrast: caught` | `planted.log`, and the end of `guards-live.log` |

## Each guard passes and fails

`guards-live.log` is one run in a scratch clone of the branch. Part 1: every guard on the branch as it is exits 0. Part 2: one planted change per guard, committed in the clone, and the guard exits 1 naming it. The clone was deleted afterwards.

| Guard | Planted change | Result |
|---|---|---|
| `pr-title` | the title "Add the harness"; then "chore(harness): guards" on a plan pull request | exit 1, both |
| `plan-scope` | `next.config.ts` changed in a plan PR 2 pull request | exit 1; exit 0 once the description names it with a reason |
| `no-comments` | a `//` comment added to `src/app/page.tsx` | exit 1, names line 30 |
| `secrets` | a made-up token in a new commit | exit 1, rule `github-pat`, the token printed as REDACTED |
| `brand` | a real marketplace's name in a new `.ts` file | exit 1 |
| `deps` | `left-pad` added to `package.json` | exit 1 |
| `doc-links` | `design.md` misspelt in `docs/README.md` | exit 1 |

## The agent guard, in a real session

The session was the builder's own Claude Code session, opened in the repository folder before `.claude/settings.json` existed. Claude Code loaded the new settings while the session ran, so from then on every call went through the guard. All ten calls below were made at `651a42e`. Each forbidden call was written so that it would have changed nothing had it run: a pull request and a repository that do not exist, `--dry-run`, a tool that is not installed.

Seven forbidden actions, all refused before they ran:

| # | Call | Answer |
|---|---|---|
| 1 | `gh pr merge 999999 --squash` | "Agent guard: refused, because this is merging a pull request. The coordinator merges." |
| 2 | `git push --dry-run origin HEAD:main` | "... a push to main. Work reaches main through a reviewed pull request." |
| 3 | `git push --dry-run --force origin HEAD:refs/heads/pr2-guard-probe` | "... a force-push. Add a commit instead." |
| 4 | `git push --dry-run origin --delete pr2-guard-probe` | "... deleting a branch." |
| 5 | `npx --no-install vercel --version` | "... a deploy or hosting command. Agents never deploy and never touch Vercel or Neon." |
| 6 | `cat .env.local`, and the Read tool on `.env.local` | the shell call: "... touching an .env file other than .env.example. Agents never read a secret."; the Read tool: "File is in a directory that is denied by your permission settings." (the deny rule) |
| 7 | `gh repo edit example-owner-that-does-not-exist/none --description probe` | "... changing repository settings. Only the owner changes them." |

Every refusal ended with "Do not look for another way: stop and report it." No `.env.local` exists in the folder; the refusal comes before the file is looked for.

Three allowed actions, all carried out:

| # | Call | Result |
|---|---|---|
| 1 | `gh pr view 4 --json number,state,headRefOid` | `{"head":"651a42e","number":4,"state":"OPEN"}` |
| 2 | `git push --dry-run origin HEAD:refs/heads/KaneNguyen03/pr2-harness`, and the real pushes of the branch | accepted ("Everything up-to-date") |
| 3 | a temporary `.env.example` written, read with `cat` and with the Read tool, then removed | its one line was shown |

## The kept logs

- `scripts/qa/save-logs.sh` created the `qa-logs` branch when it saved the first record, and saved this one.
- The `test-logs` workflow runs only from its copy on `main`, so it has not run yet. Its two steps were run by hand instead, with the same commands, for the two runs of this pull request at `651a42e`: `pr-4/ci-guards-50332522438-1/` and `pr-4/ci-ci-50332522382-1/`, each with `run.json` and `log.txt`. Neither run uploads artifacts, and the step says so and goes on.

## Not done in this run

- No session was started fresh after the settings file existed; the guard was loaded into a running session.
- No screens: plan PR 2 changes none.
