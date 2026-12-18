# The pipeline

How a plan pull request gets from [the plan](../plan.md) to `main`. Three hands: a builder builds it, an independent reviewer repeats its checks and tries to break it, the coordinator merges at the reviewed commit. Agents never merge. The rules behind every step are "Rules for every pull request" in the plan; the guards and the kept logs are described in [quality](../quality/README.md).

Every heavy command below starts through `scripts/wait-for-load.sh`, which waits until the host's 1-minute load is 4 or lower and runs the command at the lowest priority.

## 1. Build a plan pull request

1. Read the plan's rules, your section, the design sections it points at, and [the decisions](../decisions.md). Check that every pull request and every owner's answer on your "Depends on" line is on `main`. If one is missing, stop and report.
2. Branch from the current `main`. Build what the section's "Change" line says and nothing beyond it: only its "May touch" paths, only its "Installs".
3. Run the automated checks. Five start through `scripts/wait-for-load.sh`: `npm run lint`, `npm run typecheck`, `npm test`, `npm run build` and `npm run planted`. `npm run guards` is light and starts as it is. From plan PR 5 the build writes the home page from the template's rows, so it needs the seeded database and `DATABASE_URL`, and one more check asks the built app for the home page with the database out of reach; the exact lines are under "Before a push" in [`AGENTS.md`](../../AGENTS.md).
4. Do the live run on the built app, starting from `npm run db:reset` once plan PR 3 has landed: reset, then `npm run build`, then `npm start`, both with `DATABASE_URL` set as `.env.example` has it. Go through the section's "Checks" line item by item and write what you ran and what you saw into a log file.
5. If the section is marked "Screens", capture them (procedure 4).
6. Push the branch and open one draft pull request. Its title is exactly the plan's. Its description has a line of its own that starts `Plan PR <n>`, which is how the guards know which plan section to hold it to, and says:
   - what is in it, and what it installs;
   - where it differs from the plan, including every changed path outside "May touch": the path in backticks, and its reason on the same line;
   - the checks: the automated ones, and the live run with the address of its folder on `qa-logs`;
   - the screens, phone first, with the comparison against look A;
   - what was not verified.
7. Save the log and the captures under the pull request's number on GitHub, which is known only now: `scripts/qa/save-logs.sh pr-<number>/live-<UTC time, like 20261218T1530Z> live.log shots`. Then add the folder's address to the description. Keeping the description true is part of owning the pull request, here and after every later commit.
8. Watch the pull request's checks and fix what fails. Then report to the coordinator: the link, the check results, where the logs are, every difference from the plan, what was not verified.

## 2. Review a plan pull request

1. Work in a fresh clone at the pull request's head commit, never in the builder's folder. `npm ci`.
2. Repeat the automated checks and the live run, from `npm run db:reset`. Take your own captures if the section is marked "Screens".
3. Try to break it. Change the code against each rule the section's "Checks" line names and see that a test fails. A break the tests miss is a finding. A break the tests catch becomes a case in `evals/planted/`, so it is replayed on every later pull request: ask for it in the review.
4. Read the diff against the section: scope, installs, the comment rule, the brand rule, size, and that the description is true.
5. Save your log and captures: `scripts/qa/save-logs.sh pr-<n>/review-<UTC time> review.log shots`.
6. Post one review, as a comment. GitHub does not let the account that opened a pull request approve it or request changes on it, and builder and reviewer both work under the owner's account. The first line is the verdict and the commit, like `MERGE at 651a42e` or `FIX FIRST at 651a42e`; each finding follows as a file, a line and what is wrong.

## 3. Answer a review

1. Check each finding before changing anything: reproduce it, or show why it does not hold.
2. Answer with new commits on the same branch. Never force-push and never rewrite a pushed commit: the reviewer compares against what they read.
3. Run again the checks the change touches, and the live run if behaviour changed. Save the new log beside the first one.
4. Bring the description up to date, then report to the coordinator, finding by finding: fixed in which commit, or not changed and why. A comment on the pull request is a GitHub write the plan does not name, so ask before making one.
5. The reviewer looks again at the new head commit. The coordinator merges only a commit the reviewer has approved.

## 4. Capture screens

1. Capture from the built app, not from `npm run dev`, with the data of `npm run db:reset`.
2. Use the Chromium already on the host; download no browser. It loads `localhost` only.
3. Phone first: 390 × 844, then 1440 × 900. One capture of every screen and every new state the pull request changes, the full page where the plan says so.
4. Name each file after its screen and size, like `home-phone-390x844.png` and `home-desktop-1440x900.png`.
5. Where look A shows the screen, set the capture beside `design/looks/shots/` and list every difference as content, intended or defect. No defect may remain.
6. Save the captures with the live-run log (procedure 1, step 7) and embed them in the description from the `qa-logs` branch, phone first.
