# Agents

The rules every agent loads in this repository. The reasons are in [docs/design.md](docs/design.md), the order of work in [docs/plan.md](docs/plan.md), what is settled in [docs/decisions.md](docs/decisions.md).

## Before any change

- Read "Rules for every pull request" in `docs/plan.md`, `docs/decisions.md`, and the plan section of the pull request you are working on.
- Follow the procedure for your role in [docs/process/pipeline.md](docs/process/pipeline.md): build a plan pull request, review one, answer a review, capture screens.
- This is Next.js 16.5, newer than most training data. Read the matching page under `node_modules/next/dist/docs/` before writing Next.js code.

## What is never yours to do

The agent guard in `.claude/settings.json` refuses these whatever the prompt says. When it refuses, stop and report; do not look for another way. The report may quote the command that was refused.

- Merging a pull request, pushing to `main`, force-pushing, deleting a branch.
- Any deploy or hosting command. Agents never touch Vercel or Neon.
- Reading an `.env` file other than `.env.example`, or a token. Agents never read a secret.
- Changing repository settings.
- Changing the guard itself: `.claude/settings*.json`, `scripts/guards/agent-guard.mjs` and `scripts/guards/shell-words.mjs`, or moving, removing or copying over a folder that holds them.

Anything that publishes under the owner's name, changes what the public can do on the site, deletes something or cannot be undone is the owner's decision. Stop and report it; never assume it.

## Ask first

- **Installs.** Only the packages on the "Installs" line of your plan section. Anything else, ask first.
- **GitHub writes.** A builder pushes its branch, opens one draft pull request (ready for review only when its task says so), pushes follow-up commits to it and keeps its description true. Builder and reviewer save logs to `qa-logs` with `scripts/qa/save-logs.sh`. A reviewer posts one review, as a comment. Anything else, ask first.
- **What the pull request is.** Its description says so on a line of its own: `Plan PR <n>`, or `Not a plan PR`. The guards fail without it.
- **Scope.** Only the paths on the "May touch" line of your plan section. A test file beside a listed file counts, and so does the lockfile when `package.json` changes. Name anything else in the description, with its reason.

## How the code is written

- No comments, except a licence header, a constraint forced by a dependency or platform with its link, a lint suppression with its reason, a doc comment on a public API, or an issue link. Names of functions and tests carry the explanation.
- No name, colour, layout, icon, photo or copy of a real marketplace. Nothing paid.
- Aim for 600 changed lines in a pull request, unless its plan section expects more.

## On the shared host

Start a build, a test suite or a browser only when the 1-minute load is 4 or lower, and at the lowest priority: `scripts/wait-for-load.sh npm test` does both. One builder works at a time.

## Before a push

```sh
scripts/wait-for-load.sh npm run lint
scripts/wait-for-load.sh npm run typecheck
scripts/wait-for-load.sh npm test
npm run db:up && npm run db:migrate && npm run db:seed
env $(cat .env.example) scripts/wait-for-load.sh npm run build
BUILT_APP=1 scripts/wait-for-load.sh npx --no-install vitest run 'src/app/[locale]/page.test.ts'
npm run guards
scripts/wait-for-load.sh npm run planted
```

The build writes the home page from the template's rows, so it needs the seeded database and `DATABASE_URL`, read here from `.env.example`; without them it stops with "DATABASE_URL is not set". The line after it asks the built app for the home page with the database out of reach. One planted case needs the same database running.

What each guard checks, and where every test run's log is kept, is in [docs/quality/README.md](docs/quality/README.md).
