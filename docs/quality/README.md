# Quality

How Chợ Mây holds its quality, and where the record of every test run is kept. The reasons are in [design §9](../design.md#9-testing-ci-and-the-quality-harness); who does what, in which order, is in [the pipeline](../process/pipeline.md).

## The guards

Small scripts in `scripts/guards/`. Each has a self-test beside it, run by `npm test`. `npm run guards` runs all seven against the commits between `origin/main` and `HEAD`; CI runs each as its own check on every pull request (`.github/workflows/guards.yml`).

| Guard | Fails when |
|---|---|
| `pr-title` | The title is not `type(scope): subject`, or a plan pull request's title is not the plan's |
| `plan-scope` | A plan pull request changes a path outside its "May touch" line that its description does not name, in backticks, with a reason on the same line |
| `no-comments` | A script, stylesheet, shell or YAML file has a comment that is not a licence header, a link, a lint suppression with its reason, a doc comment on an export, or a tool directive |
| `secrets` | `gitleaks` finds a secret in the pull request's commits, or cannot read them |
| `brand` | The name or a brand colour of a real marketplace appears in code, copy or styles |
| `deps` | `package.json` gains a package that the plan section's "Installs" line does not list |
| `doc-links` | A relative link in `docs/` or in a document at the top of the repository does not resolve |

A pull request is a plan pull request when its description starts with `Plan PR <n>`, or when its title is one of the plan's. The three guards that need a pull request (`pr-title`, `plan-scope`, `deps`) read `PR_TITLE` and `PR_BODY`, or ask `gh` for the open pull request of the branch; with neither they say "skipped". `docs/process/plan-scope.json` holds the plan's titles, paths and installs for them, and a test fails when it allows something [the plan](../plan.md) does not name.

Known limits. `no-comments` does not read `design/`, which is reference material; a `#` inside a quoted string that runs over several lines can be misread. `brand` does not read `docs/`, `design/` or Markdown, where the rule itself has to name names. `doc-links` checks that the file exists, not the section after `#`.

## The agent guard

`.claude/settings.json` refuses seven actions in every Claude Code session opened in this repository, whatever its prompt says: merging a pull request, pushing to `main`, force-pushing, deleting a branch, any deploy or hosting command, touching an `.env` file other than `.env.example`, and changing repository settings. The deny rules catch the plain forms; `scripts/guards/agent-guard.mjs` reads every shell command, file read and connector (MCP) call before it runs, and looks inside `bash -c`, `$(...)`, a here-document or a pipe that feeds a shell, quoted strings handed to another program, wrappers such as `nice` and `npx`, and `gh api`. If the guard itself fails, the call is refused.

It errs towards refusing. A quoted sentence that spells out a forbidden command, in a commit message or a search, is refused as well: put such text in a file (`git commit -F`, `gh pr create --body-file`) or use the editor's own search. An `.env` file is created with the editor's write tool, never through the shell.

It is a guard against mistakes and injected instructions, not a sandbox: a script that hides the command, or a recursive search that happens to cross an `.env` file, gets past it. A session opened outside the repository does not load it.

## Planted defects

Each folder of `evals/planted/` is one case: `defect.patch` breaks one rule, and `case.json` names the rule and the check that must then fail. `npm run planted` (the `planted-defects` check in CI) applies each patch to a copy of the last commit and fails when the check still passes, when the check fails before the patch, or when the patch no longer applies. A reviewer's break that the tests catch is added here as a new case.

## Kept logs

GitHub deletes run logs after 90 days. The orphan branch `qa-logs` keeps them: it shares no history with `main`, is only ever added to, and is never force-pushed.

| Folder on `qa-logs` | What it holds | Written by |
|---|---|---|
| `pr-<n>/ci-<workflow>-<run>-<attempt>/` | `run.json` (jobs and results), `log.txt` (every job's log) and `artifacts/` of one CI run of that pull request | `.github/workflows/test-logs.yml`, after every run of `ci` and `guards` |
| `main/ci-<workflow>-<run>-<attempt>/` | The same, for a run on `main` | the same workflow |
| `forks/ci-<workflow>-<run>-<attempt>/` | The same, for a pull request from a fork | the same workflow |
| `pr-<n>/live-<UTC time>/` | A builder's live-run log and captures | `scripts/qa/save-logs.sh` |
| `pr-<n>/review-<UTC time>/` | A reviewer's log and captures | `scripts/qa/save-logs.sh` |

`<n>` is the pull request's number on GitHub, which is not its number in the plan. To find a run: `git fetch origin qa-logs`, then `git ls-tree --name-only origin/qa-logs pr-<n>/`. The run number is the one in the run's address on GitHub.

`scripts/qa/save-logs.sh <folder> <file or folder>...` adds one commit to `qa-logs` and leaves the checkout as it was. It refuses a folder that is already there, and, where `gitleaks` is installed, a file that seems to hold a secret. The branch is public: save nothing that should not be read by anyone.

## CI checks

`ci`: `lint`, `typecheck`, `unit`, `build`, `audit`. `guards`: the seven guards and `planted-defects`. All are required for a merge, once the owner has protected `main`. `test-logs` runs after them and is not a check of the pull request.
