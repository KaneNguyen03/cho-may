# Quality

How Chợ Mây holds its quality, and where the record of every test run is kept. The reasons are in [design §9](../design.md#9-testing-ci-and-the-quality-harness); who does what, in which order, is in [the pipeline](../process/pipeline.md).

## The guards

Small scripts in `scripts/guards/`. Each has a self-test beside it, run by `npm test`. The list of guards is the `guards` entry of `package.json`. `npm run guards` runs every guard on it against the commits between `origin/main` and `HEAD`. CI runs each as its own check and sums them up in one check named `guards` (`.github/workflows/guards.yml`). A later pull request adds a guard by adding its script, its self-test and its name on that list; CI joins the base commit's list with the pull request's, so a pull request can add a guard and cannot take one off.

| Guard | Fails when |
|---|---|
| `pr-title` | The title is not `type(scope): subject`; the description has no line that starts `Plan PR <n>` and none that starts `Not a plan PR`; or a plan pull request's title is not the plan's |
| `plan-scope` | A plan pull request changes a path outside its "May touch" line that its description does not name, in backticks, with a reason on the same line; or the description does not say what the pull request is |
| `no-comments` | A script, stylesheet, shell or YAML file has a comment that is not a licence header, a link, a lint suppression with its reason, a doc comment on an export, or a tool directive |
| `secrets` | `gitleaks` finds a secret in the pull request's commits, or cannot read them |
| `brand` | The name or a brand colour of a real marketplace appears in code, copy or styles. A colour is found as six, three or eight hex digits and as `rgb()` |
| `deps` | `package.json` gains a package that the plan section's "Installs" line does not list, sets a package to anything but one exact version, or adds or changes a script that npm runs on install |
| `doc-links` | A relative link in `docs/` or in a document at the top of the repository does not resolve |
| `migrations` | `src/server/db/schema.ts` has a change that no migration file carries; a pull request changes or deletes a file under `src/server/db/migrations/` that is already merged, or does more to the journal than add entries after the merged ones; or a migration the pull request adds says `DROP`, `TRUNCATE` or `DELETE FROM`, and `docs/decisions.md` on `main` does not name that file as approved by the owner |
| `credits` | A file in `public/catalog/` is not named `<photo>-400.webp` or `<photo>-800.webp`, a photo lacks one of the two sizes, a photo has no row in `docs/credits.md` or a row has no photo, a row lacks what it shows, its author or its source, or its licence is not CC0 1.0, public domain or CC BY, each linked to that licence's own deed |
| `image-budget` | A file in `public/catalog/` is over 120,000 bytes, is not WebP, or is not the 400 or 800 px square its name says; or `next.config.ts` does not set `images: { unoptimized: true }`, which keeps the image optimiser off |

Every pull request says what it is, on a line of its own in the description: `Plan PR <n>`, or `Not a plan PR`. A title that is one of the plan's also makes it that plan pull request. The three guards that need a pull request (`pr-title`, `plan-scope`, `deps`) read `PR_TITLE` and `PR_BODY`, or ask `gh` for the open pull request of the branch; with neither they say "skipped".

`docs/process/plan-scope.json` holds the plan's titles, paths and installs, and a test fails when it allows something [the plan](../plan.md) does not name. The guards read that file, and the `secrets` guard reads `.gitleaks.toml`, as the base commit has them, so a pull request cannot widen its own scope or excuse its own secret. Only a pull request whose base has neither file yet is judged by its own copy. The `migrations` guard reads `docs/decisions.md` the same way: the owner's approval of a migration that drops or deletes data, with the file's name in backticks, has to be on `main` before the pull request that carries the migration.

Known limits.

- The guard scripts and the workflow run from the pull request's own commit, as every `pull_request` workflow does. A change under `scripts/guards/` or `.github/workflows/` is the reviewer's to read; no later plan section lists either.
- `no-comments` does not read `design/`, which is reference material. A `#` inside a quoted string that runs over several lines can be misread, and a quoted `<<` on a shell line hides the lines after it. Any comment that carries a link is allowed, whatever else it says.
- `brand` does not read `docs/`, `design/` or Markdown, where the rule itself has to name names, and does not see a colour written as `hsl()` or by name. The colours of Tiki, Shopee, Lazada and TikTok Shop were checked against a source in the review of pull request #4 (Tiki's developer documentation, Shopee's seller pages, a copy of Lazada's guidelines, TikTok's business guidelines). Those of Amazon, eBay, Alibaba, Taobao, Temu, Etsy and Mercado Libre are written from memory and are not checked.
- `deps` reads `package.json`, not the lockfile.
- `doc-links` checks that the file exists, not the section after `#`.
- `migrations` reads the SQL as text. Any `DROP` needs the approval, also one of a constraint or an index. It does not see rows emptied by an `UPDATE`, a column whose type is changed or that is renamed, or a new migration file edited by hand to differ from what the schema says; the `integration` check catches the last of these. A merged migration is never edited, because the migrator applies a migration by its place in the journal and never compares its content: the live database would keep the old statement.

## The agent guard

`.claude/settings.json` hands every tool call of a Claude Code session opened in this repository to `scripts/guards/agent-guard.mjs` before it runs, and holds deny rules for the plain forms. Whatever the prompt says, the guard refuses:

- merging a pull request, pushing to `main`, force-pushing, deleting a branch;
- a push or merge whose target it cannot read: a wildcard refspec, a mirror setting, a git or `gh` alias, a `-c` setting or an `--input` file that decides it;
- any deploy or hosting command;
- touching an `.env` file other than `.env.example`, and reading a token;
- changing repository settings;
- changing the guard itself: `scripts/guards/agent-guard.mjs`, `scripts/guards/shell-words.mjs` and `.claude/settings*.json`. Reading them with the editor is allowed; naming them in a shell command is not. Nor is a command that moves, removes or copies over a folder that holds them (`.claude`, `scripts/guards`, `scripts`) with `mv`, `rm`, `cp`, `rsync`, `find -delete`, `git checkout -- <folder>` and the like: name the single file you mean. Listing, searching, testing and staging those folders is allowed.

It reads the `command` of any tool, not only of the shell tool, and every path a tool is given. In a command it looks inside `bash -c`, `$(...)`, a here-document, a here-string, a pipe that feeds a shell, quoted commands handed to another program, wrappers such as `nice`, `npx` and `watch`, the words `then` and `do`, `gh api` and `curl` to GitHub's API. After `git switch main`, a bare `git push` counts as a push to `main`. If the guard itself fails, the call is refused.

Text handed to `git`, `gh`, `orca`, `grep`, `rg`, `echo`, `printf`, `cat` and `tee` is read as text, so a commit message, a description, a report to the coordinator and a search may spell out a forbidden command. That stops as soon as a shell stands on the same command line. An `.env` file is created with the editor's write tool, never through the shell. A session in the repository cannot change the guard in place. The owner edits it, or a pull request does: when a task asks for a change to the guard, it is built in a clone outside this folder and comes in through review, as the fixes after the two reviews of pull request #4 did.

It is a guard against mistakes and injected instructions, not a sandbox. It does not see a command hidden in a script file or built from variables, a recursive search that crosses an `.env` file, or a command that rewrites the guard's files without naming them or their folders, such as a checkout of another commit, an archive unpacked over the repository, or `rm -rf` on a folder above `scripts`. A session opened outside the repository does not load it.

Tried in a real session, an Orca worker opened in the repository: the hook receives the tool names `Bash`, `Monitor`, `Read` and `Edit`; a forbidden command is refused through the shell tool and through `Monitor`; the deny rules written for `Bash` also stop `Monitor`. Not tried: a tool of a connector that takes a command, which no session here has.

## Planted defects

Each folder of `evals/planted/` is one case: `defect.patch` breaks one rule, and `case.json` names the rule and the check that must then fail. `npm run planted` (the `planted-defects` check in CI) applies each patch to a copy of the last commit and fails when the check still passes, when the check fails before the patch, or when the patch no longer applies; for a case that is not caught it prints the check's output. On the shared host it starts through `scripts/wait-for-load.sh`, like every test run. A reviewer's break that the tests catch is added here as a new case. A case whose check needs a database starts it with `node --env-file=.env.example`, so it reads `DATABASE_URL` from there on a builder's host, where `npm run db:up` has to be running, and from the `postgres:18` service of the `planted-defects` check in CI.

## Sandbox isolation, limits and cost

From plan PR 10. The rules are in [design §4](../design.md#4-the-public-demo-a-private-sandbox-for-every-visitor) and [§7.3](../design.md#73-rate-limits).

- **Every read is tried from another sandbox that has rows of its own.** `asAnotherSandbox` in `src/server/db/testing.ts` takes a full sandbox, writes a mark into every text column of every row it holds, and calls a read as its actor. `src/server/data/sandbox.test.ts` does that for each read, beside the template and a second full sandbox. The stranger's answer, with the mark taken out, has to be exactly what the template answered while it was alone; the second sandbox and the template have to answer exactly that too, with no mark. Ids are the same in every sandbox, so a join that forgets `sandbox_id` shows as a marked or doubled row. An empty sandbox has to get nothing, and so has a full one that has expired.
- **No read can be left out.** The same file reads `src/server/data/` from disk, folders included, and fails on an exported function that is neither on its list of reads nor on its short list of functions that are not tried, each with its reason. A new file in the data layer needs no line there to be found.
- **A copy is complete.** The same file counts the rows of every table that has a `sandbox_id`, in the template and in a new sandbox. A later table that is not copied, or not counted there, fails it.
- **The limits are constants in one file**, `src/server/data/limits.ts`. `limits.test.ts` holds them to the numbers of design §7.3 and tries each window: the last call allowed, the first refused, another subject, the next window.
- **The cost of one sandbox is measured on every run.** The last test of `sandbox.test.ts` makes 40 sandboxes in a database of its own and prints one line that starts `sandbox cost`: rows and bytes for one, the time to make and to remove one, and what 400 alive come to. It fails when 400 alive would pass 100 MB, a tenth of the free gigabyte. In CI the line is in the log of `integration`, kept on `qa-logs`. Its two write-ahead-log figures count the whole server, so they hold only when the file runs alone:

  ```sh
  node --env-file=.env.example node_modules/vitest/vitest.mjs run src/server/data/sandbox.test.ts -t 'rows, bytes and time' --reporter=verbose
  ```

  In an agent's session Vitest hides what a passing test prints; `--reporter=verbose` shows it.

Known limits. The tests use made-up values for `IP_HASH_SECRET` and `CRON_SECRET`; no check reads the real ones, so their presence and length in production are not verified by anything here. The time to make a sandbox is measured against a Postgres on the same machine, not against Neon from a Vercel function.

## Sessions, accounts and the authorisation matrix

From plan PR 11. The rules are in [design §6.4](../design.md#64-authentication-and-role-checks) and [§9.2](../design.md#92-the-authorisation-matrix).

- **The matrix** is `src/server/data/authz.matrix.test.ts`. It calls each mutation and private read of the data layer as seven callers (nobody, two buyers and two sellers of one sandbox, its admin, and the admin of another sandbox) and holds each cell to "allowed" or "refused". Whatever the cell says, every row of every sandbox that is not the caller's, the template included, has to be unchanged afterwards.
- **No function can be left out.** The same file reads the data layer from disk and fails on an exported function that is neither a row of the matrix nor on its list of functions that are not, each with its reason. `sandbox.test.ts` holds the same folder to its own two lists, and `src/server/auth` to a third, so a new function has to be placed in both files. A function is found in a script of any kind and inside an exported object.
- **Only `src/server/auth/actor.ts` reads the cookie and the request's headers**; the matrix file fails when another file imports `next/headers`.
- **Passwords, tokens and the cookie** are tried in `src/server/auth/*.test.ts`; sessions, limits and accounts against a real database in `src/server/data/users.test.ts`.
- **On the built app**, `src/app/[locale]/page.test.ts` enters, switches role, registers, signs in and out and starts over through the pages' own forms, as a browser without scripts would. It holds the cookie to its attributes, three visitors to three different pages of one address, a post from another origin and a made-up cookie to a refusal, and the server's log to holding no token, password, email or address.

## The cart

From plan PR 12. The rules are in [design §3.1](../design.md#31-buyer), [§6.4](../design.md#64-authentication-and-role-checks) and [decisions](../decisions.md) B25 to B29.

- **The rules of a cart** are tried against a real database in `src/server/data/cart.test.ts`: 1 to 10 of a product and never above its stock, also for twelve taps at the same moment; a product that is not active, of a shop that is not open, or of the seller's own shop; nobody, an admin, a suspended user, an expired sandbox and an actor who names the template; the limit of changes a minute. The statement that writes reads the product's status, its shop's owner and its stock itself: three tests change one of them after the request was let in and just before the write, and the write has to refuse.
- **A cart is read from another sandbox that has a cart of its own**, with `asAnotherSandbox`, in the same file. The cart functions take an actor and never a sandbox, so they stand on the list of functions `sandbox.test.ts` does not try itself, with that reason; they are four rows of the matrix.
- **Four planted cases** break one line of `src/server/data/cart.ts` each: `cart-line-of-another-buyer-reached` (the user is taken out of the ownership check; the matrix does not see it, because it compares only the rows of other sandboxes), `cart-more-than-ten-past-the-write`, `sellers-own-product-into-cart` and `cart-stock-not-read-in-the-write`.
- **On the built app**, the third test of `src/app/[locale]/page.test.ts` adds, changes and removes through the pages' own forms as three visitors. It holds each count and each cart to its own visitor, twice over, in the page and in the answer a script would fetch, and a post from another origin, a made-up product or quantity, an admin, a seller's own product and a sixth sandbox from one address to a refusal that is written on the page.
- **A page asked for ahead of a visit.** A browser fetches the pages behind the links it shows before they are tapped. The same test sends those requests with a session, for the cart and for a product, and holds the server's log to no "while prerendering" line: a session is held against the clock only for the request it came with (`sessionHash` in `src/server/auth/actor.ts`), so such a page is never written for a visitor.
- **What a visitor sees** is tried in `src/features/cart/*.test.tsx`: the cart page, the header's count and name, the buy box, and what each control sends. After a line is removed the focus has to be on the cart's heading and a status line beside it has to say what was removed; after an add that takes the last room the focus has to be on the link to the cart.

Known limits. A refusal is read from the page's markup, never from the whole answer: every refusal's words are handed to the forms, so they are in every page whether or not anything was refused. In a browser the buy box, the cart's stepper and its remove button have been pressed only by the builder's own runs, with a script kept beside their log on `qa-logs`; no check of the repository repeats that until plan PR 15 brings the end-to-end harness. Where the focus goes after "Xóa", and after an add that takes the last room, is held in jsdom only: no browser has run that code, and no screen reader has been heard.

## The money rules

From plan PR 13. The rules are in [design §5.3](../design.md#53-rules-in-pure-code) and [decisions](../decisions.md) B32 to B42. They are pure functions in `src/domain`: no database, no framework, no clock of their own.

- **The golden carts** are `evals/golden/pricing.json`: 50 carts, each with the reason for its numbers. Each was worked out by hand and committed before the rule it holds existed: 45 as the first commit of the pull request, and five for equal remainders before the tie rule changed after the review. All matched on the first run. `src/domain/pricing.test.ts` replays each one through `priceCheckout`, holds the set to its edges (99.000 ₫ exactly, one đồng under and over, every reason a code is refused, a shared code with đồng left over, the same shops listed in another order), and prints every cart with its sums. A cart that does not name its shops (`shopIds`) has them named a, b, c in the order listed. A cart is changed only by working it out again, never by copying what the code answers.
- **The state tables** are tried pair by pair in `src/domain/states.test.ts`: every "from" against every "to" for every role, 75 cases for orders, each a test named for its verdict. The expected tables are written out in the test, apart from the code's, and it prints the order table. A state or a role the table does not know is refused. The same file holds a seller to the review: a product that is hidden, changed and shown again has to pass an admin, and a field the edit rule does not know is reviewed.
- **Ten thousand random carts** run in `src/domain/pricing.random.test.ts` from a fixed seed, one in three with a shop that repeats the one before it, so that remainders tie. For each cart the shares of the discount have to sum exactly to a discount worked out apart, in exact integers; be whole, never negative and never more than their order's subtotal; every đồng left over has to be with a larger remainder than any shop that got none, or with the earlier id when the remainders are equal; and the same cart with its shops listed backwards has to give every shop the same order. A failure names the cart and the seed, with the line that replays it: `PRICING_SEED=<seed> npx --no-install vitest run src/domain/pricing.random.test.ts`. Another seed tries other carts.
- **Six planted cases**: `free-shipping-one-dong-early`, `allocation-remainder-dropped`, `left-over-dong-to-the-first-shops`, `equal-remainders-by-list-order`, `buyer-cancels-a-shipped-order` and `hidden-product-edited-without-review`.
- **Line coverage of `src/domain` is at least 95 %**, from plan PR 23. `npm test`, which is the `unit` check, measures it with Vitest and its provider `@vitest/coverage-v8`, the install the owner approved ([decisions](../decisions.md), O3): the run prints every file of the folder with its coverage and fails under 95 % of lines. The table is in the log of `unit`, kept on `qa-logs`. The planted case `domain-file-loses-its-tests` renames the tests of `states.ts` out of the run, and `npm test -- src/domain` has to fail. A file run alone is started as `npx --no-install vitest run <file>`, which measures nothing; `npm test -- <file>` would fail on the coverage of the files it left out.

Known limits. The golden carts and the random carts share one reading of design §5.3, the builder's: a rule misread there is misread in both. No cart is priced against a real order row until plan PR 14. The 95 % is of the folder as a whole, not of each file, and of lines, not of branches. In `unit` a line counts when any test of the run reaches it, not only the folder's own tests; the planted case runs the folder's own tests alone.

## The checkout

From plan PR 14. The rules are in [design §5.2](../design.md#52-rules-the-database-enforces), [§5.4](../design.md#54-the-checkout-transaction) and [decisions](../decisions.md) B43 to B52.

- **The transaction** is tried against a real database in `src/server/data/checkout.test.ts`. A cart of two shops becomes one order for each, priced by `src/domain`, and the stored orders are held to what `readCheckout` showed before the press. Cash on delivery, a wallet that holds exactly the total and one that is a đồng short are tried apart. Every refusal is held to "nothing is written", by comparing every row of every table that carries a sandbox before and after: a product no longer sold, a closed shop, the buyer's own shop, more than is left, a short wallet, a suspended buyer, an expired sandbox, nobody, an admin, an actor who names the template, an empty cart, a sum past what an amount may be.
- **What a caller sends is not trusted.** Eleven malformed requests are refused before any row is read and spend none of the hour's checkouts. A request that also carries a total, a price, a buyer and a sandbox costs what the rules say.
- **The race for the last unit is held at a gate.** Eight buyers press for one unit. A trigger the test puts on `checkouts` makes each press wait inside its transaction until all eight are waiting on a lock, so the transactions always overlap: one order, stock 0, seven told it is sold out. The same gate holds a key pressed twice at the same moment to one order, and one buyer pressing under two keys, as from two tabs, to one order and an empty cart for the other press: the buyer's row is locked before the cart is read. A second test lets eight buyers whose carts hold the same products, put in in opposite order, all order at once; it shows that none is lost, not the order of the locks, because the cart's key hands the rows over in product order anyway.
- **The database's own checks** are tried one by one against a placed order: seventeen statements, each refused by the constraint named for it, and a row of each new table that points into another sandbox.
- **Isolation.** `sandbox.test.ts` finds the five new functions and lists each with the reason it is tried elsewhere; they are five rows of the matrix, whose world gives every shopper an order. `checkout.test.ts` reads orders, wallet, address and the priced cart from a second sandbox that has orders of its own, uses one key from another buyer and from the same user id in another sandbox, and ends a sandbox that has orders: its rows of all six tables go, and nothing of another sandbox or of the template.
- **Six planted cases**: `checkout-product-row-lock-removed`, `checkout-stock-check-skipped`, `checkout-cart-read-before-the-buyer-lock`, `checkout-buyer-lock-removed`, `order-read-without-its-sandbox` and `checkout-key-read-without-its-sandbox`.
- **The script of the plan's visible result** is `seed/demo-order.test.ts`. It enters as the demo buyer of a new sandbox, fills a cart from two shops, pays from the demo wallet and prints the orders, the stock before and after, and the ledger. It runs in every `integration` check, so its output is in that check's kept log. On a builder's host, with `npm run db:up` running:

  ```sh
  node --env-file=.env.example node_modules/vitest/vitest.mjs run seed/demo-order.test.ts --reporter=verbose
  ```

  It orders in a database of its own on the server `DATABASE_URL` names, and stops when that names any host but this machine.

Known limits. Without the lock on the product rows the database still refuses to oversell, because the stock cannot go below zero; what the planted case holds is that the second buyer is refused and does not meet a server error. The database checks each row, not the sums across rows: it would take an order whose subtotal is not the sum of its lines, a checkout that is not the sum of its orders, a payment that is not its checkout's total and a wallet that is not the sum of its entries, and nothing in it refuses a change to a ledger entry. The first test of the file holds those sums for one checkout. Freedom from deadlock is argued from the order of the locks (B45) and tried with eight buyers at once: a later transaction that takes the same rows in another order is caught by no test here. No page calls these functions before plan PR 15, so none of this has run in a built app or a browser, and the time a checkout takes from a Vercel function to Neon is not measured. The cost test measures a new sandbox; what orders add to one was measured once by hand (B52) and no check repeats it. Of the 34 names in `provinces`, 31 were confirmed by a search on 2026-12-26.

## The checkout page and the end-to-end harness

From plan PR 15. The rules are in [design §5.4](../design.md#54-the-checkout-transaction), [§7.1](../design.md#71-the-boundaries), [§9.1](../design.md#91-layers) and [decisions](../decisions.md) B55 to B62.

- **End to end, on the built app, in a browser.** `npm run e2e` starts `next start` on 127.0.0.1 with made-up secrets and runs `e2e/*.e2e.ts` in Chromium at 390 × 844 and at 1440 × 900 (`playwright.config.ts`). It needs the build and a migrated, seeded database in `DATABASE_URL`. On the shared host nothing is downloaded: Playwright 1.65.1 asks for Chromium revision 1255, which is already there.

  ```sh
  env $(cat .env.example) scripts/wait-for-load.sh npm run build
  env $(cat .env.example) scripts/wait-for-load.sh npm run e2e
  ```

  In CI the `e2e` check has a `postgres:18` service of its own, fetches Playwright's own browser, and reaches nothing outside the job: no live site, no live database, no secret.
- **The journey** (`e2e/buy.e2e.ts`): browse to a product, search without diacritics for another, add both, see the cart by shop, check out by cash on delivery and see two orders; pay from the demo wallet; a wallet that is short is told so, nothing is ordered, and the same form then orders by cash. After the order the visitor's own product page shows the lowered stock while a stranger still sees the template's.
- **A press never orders twice** (`e2e/press.e2e.ts`): two presses sent before the first is answered place one order; an order whose answer is lost on purpose is not placed again by the next press, which leads to the same confirmation. A cart changed in another tab is refused as changed and the page shows the new sums. A telephone number that is not one is refused beside its field, which takes the focus.
- **The boundaries** (`e2e/boundaries.e2e.ts`): the browser's own press, sent again with the visitor's cookie from three other origins, is refused and orders nothing, and from the site's own origin it orders. A form changed by hand (a key that is not a UUID, a mark of 5.000 characters, an unknown payment method, a province off the list, a recipient of 5.000 characters, a control character, text after a telephone number) is refused in words on the page and orders nothing. A confirmation is asked for as its visitor, as another visitor and as nobody, twice over, as a page and as the answer a script fetches and a link fetches ahead of a visit: only its visitor is shown it, and no answer is marked for a shared cache. Ten made-up ids each get the page that says the order is not there.
- **An axe scan** (`e2e/a11y.e2e.ts`) of the home page, a product, the cart, the checkout, the checkout with an error on it and the confirmation finds nothing serious or critical, at both sizes.
- **Beside the code**, in `src/features/checkout/*.test.ts(x)`: the compare of a press with what the page showed, the bound on every field before anything reads it, the redirect that never follows an address the form names, the id of a confirmation held to a UUID before any query, a key of its own for each rendering, and what the form and both pages show in every state. `src/features/cart/CartView.test.tsx` holds the product page's offer to the visitor's own sandbox and the cart's sums to `src/domain`.
- **The new read**, `catalog.readOffer`, is tried from another sandbox with the other reads in `sandbox.test.ts`; `index.ownOffer` is held to slugs the template lists in `index.test.ts`.
- **Five planted cases**: `checkout-changed-cart-ordered-anyway`, `checkout-key-shared-by-every-form`, `confirmation-id-read-unvalidated`, `product-page-offers-the-template-stock` and `sandbox-filter-dropped-from-offer`.
- **Captures.** `E2E_SHOTS=<folder> npm run e2e -- e2e/screens.e2e.ts` writes every screen of the checkout at both sizes, named as the pipeline asks; without `E2E_SHOTS` that file is skipped.

Known limits. The compare of a press with what the page showed runs just before the transaction, not inside it (B57). The planted cases are caught by the tests beside the code, because the `planted-defects` check has no browser: a break that only the end-to-end tests would see is not replayed. A test waits for the page it navigates to and for React to take over a form before it acts, because Next.js keeps the page before mounted and hidden, and a click that lands before hydration is lost; a real visitor who taps the stepper in that first instant loses the tap too. On a product page the template's offer stands in, marked `aria-busy`, until the visitor's own arrives: a quantity chosen on the stand-in goes back to 1 when it is replaced, so the tests wait for the mark to go, and a visitor whose own offer is slow to come can meet the same. The first add of a visit also replaces the document's `<title>` element, because Next.js streams a page's metadata apart from the page; on a server that has just started, the new one can come a moment after the rest, and for that moment the document has no title. The axe scan therefore starts once the document has its title; it met the gap in 2 of 23 runs on the host. One run makes about 30 sandboxes, and the demo allows 120 an hour: on a builder's host a fourth run within the hour is refused as "the demo is full" until the counters of the local database are cleared. The end-to-end tests run in Vietnamese only; the English pages are held by the tests beside the code. The pages are not tried in Firefox or Safari, with a screen reader, or behind Vercel's network: that the static part of a page is the same for everybody there is argued from what the built app answers, not measured. How long a press takes from a Vercel function to Neon is not measured.

## Kept logs

GitHub deletes run logs after 90 days. The orphan branch `qa-logs` keeps them: it shares no history with `main`, is only ever added to, and is never force-pushed.

| Folder on `qa-logs` | What it holds | Written by |
|---|---|---|
| `pr-<n>/ci-<workflow>-<run>-<attempt>/` | `run.json` (jobs and results), `log.txt` (every job's log) and `artifacts/` of one CI run of that pull request | `.github/workflows/test-logs.yml`, after every run of `ci` and `guards` |
| `main/ci-<workflow>-<run>-<attempt>/` | The same, for a run on `main` | the same workflow |
| `pr-<n>/live-<UTC time>/` | A builder's live-run log and captures | `scripts/qa/save-logs.sh` |
| `pr-<n>/review-<UTC time>/` | A reviewer's log and captures | `scripts/qa/save-logs.sh` |

`<n>` is the pull request's number on GitHub, which is not its number in the plan. To find a run: `git fetch origin qa-logs`, then `git ls-tree --name-only origin/qa-logs pr-<n>/`. The run number is the one in the run's address on GitHub.

A run of a pull request from a fork is not kept: the fork chooses what its log and its artifacts say, and `qa-logs` is public. `run.json` is written first, so a log that cannot be fetched still leaves the record of the run.

`scripts/qa/save-logs.sh <folder> <file or folder>...` adds one commit to `qa-logs` and leaves the checkout as it was. It refuses a folder that is already there and a file that seems to hold a secret, and it saves nothing where `gitleaks` is not installed to check. The branch is public: save nothing that should not be read by anyone.

## CI checks

`ci`: `lint`, `typecheck`, `unit`, `build`, `audit`, `integration` and `e2e`. `integration` applies the migrations to a `postgres:18` service, writes the template and runs every test file with `DATABASE_URL` set. A test that needs a database is skipped wherever the variable is not set, which is the `unit` check; because `integration` runs all of them and not a list of folders, such a test cannot be skipped in both, wherever its file is. `build` has the same service and writes the template before it builds, because the home page is written from the template's rows at build time; it then starts the built app with the database out of reach and asks for the home page twice in each language. On a builder's host `npm run test:db` does the same against the database of `npm run db:up`. Each of those test files makes a database of its own and removes it. `guards`: one check per guard, the summary check `guards`, and `planted-defects`. Seven are required for a merge once the owner has protected `main`: the five of `ci`, `guards` and `planted-defects`. The summary is the one to require, because it stays the same when a later pull request adds a guard. `integration` joins the required checks when the owner adds it to the protection of `main`; that is a repository setting. So does `e2e`, from plan PR 15: it builds the app against a database service of its own, fetches a browser and runs `npm run e2e`. `test-logs` runs after them and is not a check of the pull request.
