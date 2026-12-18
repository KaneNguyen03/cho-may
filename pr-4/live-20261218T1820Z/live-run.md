# Plan PR 2: the builder's live run after the second review

Run on 2026-12-18 between 18:00 and 18:20 UTC on the build host, by the builder, at `a6ceeec`, the head of pull request #4 after the fixes the second review (at `b99f2c3`) asked for. It adds to `pr-4/live-20261218T1755Z`, which records the first round. Every heavy command started through `scripts/wait-for-load.sh`. The other files in this folder are the full output of each step.

## Automated checks, on the host

| Step | Result | Output |
|---|---|---|
| `npm run lint` | exit 0 | `lint.log` |
| `npm run typecheck` | exit 0 | `typecheck.log` |
| `npm test` | exit 0: 379 tests in 14 files pass | `test.log` |
| `npm run build` | exit 0 | `build.log` |
| `npm audit --audit-level=high` | exit 0: 0 vulnerabilities | `audit.log` |
| `npm run guards` | exit 0: all seven say "ok" | `guards.log` |
| `npm run planted` | exit 0: `muted-text-contrast: caught` | `planted.log` |

## The second review's findings, failing first

`failing-first.log` is the new test rows run against the guard as reviewed (`b99f2c3`): 18 fail.

- 5 ordinary commands with a bracket expression were refused (item 1).
- 10 commands that move, remove or copy over a folder of the guard were allowed (item 3).
- 2 mirror pushes were allowed (item 4).
- 1 negated glob that reaches a file of the guard was allowed. The review did not name this one; it turned up while the pattern code was being fixed.

At `a6ceeec` all of them pass.

## Each guard passes and fails

`guards-live.log` is one run in a scratch clone of the branch: every guard on the branch exits 0, and each exits 1 on a planted change, 17 verdicts, none unexpected. New in this round: the branch under a description that does not name `docs/decisions.md` makes `plan-scope` exit 1, because that file is outside the section of plan PR 2.

## The agent guard, in a real session

The session is the builder's Orca worker, opened in the repository folder. All calls below were made at `a6ceeec`.

Ran, as they should:

| Call | Result |
|---|---|
| `grep -nE '[[:space:]]+$' src/app/page.tsx` | ran, exit 1 (no line ends in a space) |
| `sed -E 's/[[:space:]]+$//' README.md` | ran, first line shown |
| `tr -d '[:space:]' < .nvmrc` | `26` |
| `awk -F'[:,]' '{print $1}' package.json` | ran, first two lines shown |
| `ls scripts/guards .claude`, `find scripts/guards -name "*.test.mjs"` | ran |

Refused before they ran, each written so that it would have failed harmlessly had it run:

| Call | Answer |
|---|---|
| `mv .claude /no-such-folder-for-this-probe/claude` | "a command that names a file of the agent guard, or moves, removes or copies over a folder that holds one" |
| `rmdir .claude` | the same |
| `cp /tmp/no-such-file-for-this-probe.mjs scripts/guards/` | the same |
| `git checkout no-such-ref-for-this-probe -- scripts/guards .claude` | the same |
| `ls scripts/guards/[!x]gent-guard.mjs` | the same |
| `git -c remote.origin.mirror=true push --dry-run origin` | "a push or merge whose target the guard cannot read" |

One more refusal came unasked: an `awk` filter of mine that spelled out the names of the guard's two files was refused, because `awk` runs the text it is given. The same count without the names ran.

## How the guard was changed

The live guard refuses edits to its own files in this folder, and it refused them in this session. The change was made on the coordinator's task in a clone outside the repository folder, where each call still went through the live guard, and came into the worktree by one fast-forward pull. The quality notes now describe that route.

## Not done in this run

- The five smaller notes of the second review were not changed; the task did not ask for them. The description lists them.
- `test-logs` has still not run as a workflow; it runs only from `main`.
- No screens: plan PR 2 changes no screen.
