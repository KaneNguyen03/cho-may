# Security at the trust boundaries, as built

The walk plan PR 22 asks for: [design §7.1](design.md#71-the-boundaries) row by row against the code, with the proof for each row. A proof is a test by its name, or a file and line. A row without one is a finding, and each finding below was fixed, in the pull request of plan PR 22 or in the one it names, with a test that failed first and a planted case.

Walked on `main` at `4f3caea`, the commit that holds every feature of the plan. Tests run in GitHub Actions on every pull request; their logs are kept on the `qa-logs` branch ([quality](quality/README.md#kept-logs)).

## The nine boundaries

| # | Boundary | Control, as built | Proof | Finding |
|---|---|---|---|---|
| 1 | Browser to server action or route | Every change a visitor makes is a Server Action (seven `actions.ts` files under `src/features`) or a photograph sent to the upload route; `/api/media` only reads, and the clean-up route is the scheduler's (row 8). Next.js refuses an action whose `Origin` is not the host asked. The upload route makes the same check itself (`src/app/api/upload/route.ts:25`). The cookie is `__Host-`, `HttpOnly`, `Secure`, `SameSite=Lax` (`src/server/auth/session.ts:32`). A checkout carries a key and is placed once. | `e2e/boundaries.e2e.ts`: "the press of the checkout, sent again from another origin with the visitor's own cookie, is refused and orders nothing". `src/server/auth/session.test.ts`: "the cookie is host-only, kept from scripts, sent over HTTPS only and not on a cross-site POST". `src/server/data/checkout.test.ts`: "a key that was used before answers with the first result and orders nothing twice". `src/app/api/upload/route.test.ts`: the table of requests that carry no right `Origin`. `src/features/actions.test.ts`: "%s, called by hand with something that is not a form, answers a refusal in words and never fails", all 13 actions. Planted: `upload-taken-from-another-site`, `checkout-key-shared-by-every-form`, `action-reads-what-is-not-a-form`. | **F5** |
| 2 | Any input | Each data-layer function holds what it is handed to a Zod schema before it asks the database anything; text is tidied and capped in the schema and again by a check in the table. React draws typed text as text. No typed text becomes an address: every `href` built from a row is a slug or an id the server made (`underANewSlug` in `src/server/data/shops.ts`, `photo()` in `src/features/home/photos.ts`). | `src/server/data/authz.matrix.test.ts`: "%s, handed what its schema does not take, never fails and changes no row, and a mutation answers each time with a refusal", one test for each of the 39 functions that take input. `eslint.config.test.ts`: "lint refuses HTML set from a string in %s". Each schema's own tests sit beside its function. Planted: `mutation-takes-what-its-schema-refuses`, `html-set-from-a-string-passes-lint`, `typed-text-stored-untidied`. | **F1, F2** |
| 3 | Session to data | `getActor()` is the only reader of the cookie (`src/server/auth/actor.ts:26`). Every data-layer function takes the actor and checks scope, role and ownership itself. | `src/server/data/authz.matrix.test.ts`: "%s as %s is %s, changes or shows no row of a sandbox that is not the caller's, and is in the audit log if an admin changed anything by it", 53 functions by 7 callers; "every function of the data layer is a row of the matrix, or is named with the reason it is not"; "only src/server/auth/actor.ts reads the cookie and the headers of a request". Planted: `seller-ownership-check-dropped`, `admin-area-open-to-a-seller`, `order-cancelled-by-another-buyer` and others of `evals/planted`. | None |
| 4 | Sandbox to sandbox | Every table of a visitor's rows has `sandbox_id` in its key and in its foreign keys; the sandbox comes from the session only; an ended sandbox is refused on every lookup (`stillOpen`, `src/server/data/sandbox.ts:16`). An uploaded photograph is served to a session of its own sandbox only. | `src/server/data/sandbox.test.ts`: "%s, called as an actor of another sandbox, gets the rows of that sandbox and of no other"; "%s cannot reach a sandbox that has expired"; "a row that points into another sandbox is refused"; "every function of every file in the data layer is tried from another sandbox, or named with the reason it is not". `e2e/boundaries.e2e.ts`: "a confirmation is shown to the visitor who ordered and to nobody else, is never marked for a shared cache". `e2e/launch.e2e.ts`: "no page asked for with a visitor's session, in any role, is marked for a shared cache". `src/app/[locale]/page.test.ts`: "on the built app a page of one visitor, and every page asked for with the session cookie, is sent as private and not to be stored …". Planted: `sandbox-filter-dropped-from-catalogue`, `sandbox-expiry-check-skipped`, `photograph-served-without-its-sandbox`, `voucher-read-without-its-sandbox`, `order-read-without-its-sandbox`, `page-with-a-session-left-to-any-cache`, `page-of-one-visitor-left-to-any-cache`. | **F6**, on the live site only |
| 5 | Upload | Type by the first bytes, 3 MiB, a pixel limit, one picture and nothing after it, re-encoded to WebP with no metadata, a private store, six places a sandbox and fifty stored a day. | `src/app/api/upload/route.test.ts`: "the golden file %s, declared as %s, is refused as …" and "the golden file %s, declared as %s, is stored under a name that holds nothing of its own", over the 38 files of `evals/golden/uploads`. `src/server/media/image.test.ts`. `src/app/api/media/[id]/route.test.ts`: "a photograph of another sandbox, one that was never stored and one whose file is gone get the same …". Planted: `upload-trusts-its-declared-type`, `upload-keeps-the-bytes-it-was-sent`, `seventh-photograph-taken`. | None |
| 6 | Sign-in | scrypt at N=2^16, r=8, p=2; one answer and the same work for a wrong password and an unknown email; ten tries in 15 minutes for an address and for an account; thirty hashes an hour for everyone together. | `src/server/auth/passwords.test.ts`: "the work is one of the settings OWASP lists for scrypt". `src/server/data/users.test.ts`: "signing in gives a new token as that user; a wrong password and an unknown email get the same answer after the same work"; "an eleventh sign-in in fifteen minutes is refused from one address, and for one account from any address". Planted: `password-compared-as-plain-text`, `sign-in-limit-skipped`, `password-work-bound-skipped`. | None |
| 7 | Anyone to the free tier | Every mutation counts against a limit before it writes; every row a visitor can add is bounded for the sandbox's life; all the numbers are constants of `src/server/data/limits.ts`. | `src/server/data/authz.matrix.test.ts`: "%s, with every counter of the limits spent, is refused and changes no row, unless it is named with the reason it has no counter of its own", one test for each of the 28 mutations. `src/server/data/limits.test.ts`: "%s allows its number in one window, refuses the next, and starts again in the next window". `src/security.test.ts`: "the table of limits in docs/security.md is the limits of the code". `src/server/data/sandbox.test.ts`: "a sandbox at every bound at once …", which fails above 900 MB for 400 sandboxes. Planted: `mutation-without-its-counter`, `role-tap-not-counted`, `sign-out-not-counted`. | **F3** |
| 8 | Scheduler to clean-up route | The route compares `Authorization` with `Bearer $CRON_SECRET` in constant time (`src/server/auth/bearer.ts:10`) and answers 401 with nothing in it otherwise. | `src/app/api/cron/cleanup/route.test.ts`: "answers 401 with nothing in it, and removes nothing, for %s", ten headers; "answers 401 to everyone when CRON_SECRET is %j". Planted: `clean-up-route-open-to-anyone`, `readiness-route-open-to-anyone`. | None |
| 9 | Repository to production | Migrations are SQL files in the repository; the `migrations` guard fails when they disagree with the schema or drop data without the owner's recorded word; `secrets` reads every commit of a pull request; the agent guard refuses a merge, a deploy and a read of a secret. | The guards' own tests, `scripts/guards/*.test.mjs`; `src/server/db/schema.test.ts`. What each guard checks is in [quality](quality/README.md#the-guards). | None |

## Findings, and what was done

| # | Row | What was missing | Fix | Seen failing first | Planted case |
|---|---|---|---|---|---|
| F1 | 2 | The design names "a guard fails on `dangerouslySetInnerHTML`" as the proof that typed text is never drawn as HTML. No guard and no lint rule did so. No file under `src` used it, so nothing was exposed; the rule was simply not held. | Lint refuses `dangerouslySetInnerHTML` as a JSX attribute or a plain object key, an assignment to `.innerHTML` or `.outerHTML`, and a call of `insertAdjacentHTML`, in every file under `src`, tests included (`eslint.config.mjs`). It is a tripwire, not a proof: it does not see a quoted or computed name (`box['innerHTML']`), `Object.assign`, `document.write`, `setHTMLUnsafe` or `srcdoc`. What a review looks for is the same list. | `eslint.config.test.ts` | `html-set-from-a-string-passes-lint` |
| F2 | 2 | "A schema on every action and route" was held function by function, by each one's own tests. Nothing failed when a new function took input without one. | A registry beside the authorisation matrix: every one of its 53 rows is in the list of what it is handed, or is named with the reason it takes nothing a visitor typed. Each of the 39 with input is handed ten values no schema takes, and must never fail and change no row. | The tests passed at once for all 39: no function was found without its schema. | `mutation-takes-what-its-schema-refuses` |
| F3 | 7 | Two mutations had no counter at all: a role tap by a visitor who already has a sandbox (`enterAs`) and a sign-out (`signOut`). Each replaces a session row, so one visitor could write without bound (the review of pull request #28 named it). | A new limit, `session`: 30 changes a minute for a sandbox (decision B143). The same registry now calls each of the 28 mutations with every counter spent: it must be refused and change no row, or be one of the two named with the reason it needs no counter of its own. | The `integration` log of commit `4c22b83` on `qa-logs`: `users.enterAs` and `users.signOut` fail there. | `role-tap-not-counted`, `sign-out-not-counted`, `mutation-without-its-counter` |
| F4 | 7 | Two tests named a bound that the code no longer has: "20 checkouts … 12 shops" in `limits.test.ts` and "6 checkouts" in `checkout.test.ts`. Their assertions were right. | The names say 12 checkouts and 8 shops. The table below is now compared with the code by a test, so a document cannot fall behind again. | — | — |
| F5 | 1 | Three of the thirteen Server Actions read the form before asking whether it was one: `signInWith`, `registerWith` and the demo bar's `demo`. A call made by hand with anything else ended in a server error (`TypeError: form.get is not a function`), where the other ten answered a refusal. No row was touched: the failure came before any query. The review of pull request #20 had named it for the checkout and the cart, and it was fixed there only. | Each of the three asks first and answers a refusal. One test finds every `actions.ts` under `src/features` and calls every action with eight things that are not a form. | `src/features/actions.test.ts`, run before the fix: the three fail and ten pass. | `action-reads-what-is-not-a-form` |
| F6 | 4 | **On the live site a visitor's pages were labelled `public, max-age=0, must-revalidate`.** Read on 2026-12-27 in the live run of pull request #29 (`qa-logs`, `pr-29/live-20261227T2253Z`) and again by its reviewer: with a session, the cart, the checkout, the orders and a confirmation that held the typed name came with that label, `x-vercel-cache: HIT` or `PRERENDER`, no `ETag` and no `Vary: Cookie`. The host puts the label of a page's prerendered part on the whole response; on `next start` the same pages were already private, so no test could see it. Nobody else was handed such a page: a request without the session got "Không tìm thấy đơn hàng này" twice. What it left open was a cache that does not keep the rules, between a visitor and the site, and the browser's own Back on a shared computer. | Two rules in `next.config.ts` (pull request #30, merged ahead of the launch as `f3f0d5e`): the seven folders of one visitor's pages, whoever asks, and any page under a language asked for with the session cookie, are sent with `Cache-Control: private, no-store`. **Read on the live site after that merge (decision B150): the host sends the rule's label**, and a page of the template without a session keeps `public, max-age=0, must-revalidate` and its place in the host's cache. | The `build` log of `679e167` (`qa-logs`, `pr-30/ci-ci-52188820749-1`): the built-app test fails at `/vi/cart`. | `page-with-a-session-left-to-any-cache`, `page-of-one-visitor-left-to-any-cache` |

## Every mutation: who may, what it takes, its limit, its audit line

Held by four tests of `src/server/data/authz.matrix.test.ts`, which call the real functions on a real Postgres:

1. **Who may.** "%s as %s is %s …": each of the 53 rows as each of seven callers. A function that is in the code and not in the table fails "every function of the data layer is a row of the matrix, or is named with the reason it is not".
2. **What it takes.** "%s, handed what its schema does not take, never fails and changes no row, and a mutation answers each time with a refusal".
3. **Its limit.** "%s, with every counter of the limits spent, is refused and changes no row, unless it is named with the reason it has no counter of its own". The two named: `startOver`, which removes the caller's own sandbox once, and `settleUpload`, which finishes a place a counted claim took.
4. **Its audit line.** The first test also holds that whatever an admin changes writes exactly one line of the audit log, as that admin, and that nothing else writes any.

## The limits, and where each is enforced

The numbers are the constants of `src/server/data/limits.ts`. The test "the table of limits in docs/security.md is the limits of the code, each counted in the file the table names" (`src/security.test.ts`) reads this table and fails when a number, a window or a file here differs from the code; the test after it does the same for the bounds.

| Limit | Most | In | Counted for | Enforced in | Decision |
|---|---|---|---|---|---|
| `sandboxPerAddress` | 5 | an hour | an address | `src/server/data/sandbox.ts` | design §7.3 |
| `sandboxOverall` | 120 | an hour | everyone | `src/server/data/sandbox.ts` | design §7.3 |
| `signIn` | 10 | 15 minutes | an address, and an account | `src/server/data/users.ts` | B20 |
| `register` | 5 | an hour | a sandbox | `src/server/data/users.ts` | B20 |
| `session` | 30 | a minute | a sandbox | `src/server/data/users.ts` | B143 |
| `passwordWork` | 30 | an hour | everyone | `src/server/data/users.ts` | B24 |
| `search` | 60 | a minute | an address | `src/server/data/search.ts` | B8 |
| `cart` | 120 | a minute | a sandbox | `src/server/data/cart.ts` | B25 |
| `checkout` | 20 | an hour | a sandbox | `src/server/data/checkout.ts` | B48 |
| `cancel` | 60 | an hour | a sandbox | `src/server/data/orders.ts` | B67 |
| `seller` | 30 | a minute | a sandbox | `src/server/data/products.ts` | B82 |
| `review` | 20 | an hour | a sandbox | `src/server/data/reviews.ts` | design §7.3 |
| `admin` | 30 | a minute | a sandbox | `src/server/data/users.ts` | B114 |
| `uploadOverall` | 50 | a day | everyone | `src/server/data/uploads.ts` | B98 |
| `uploadAttempt` | 30 | an hour | a sandbox | `src/server/data/uploads.ts` | B98 |
| `media` | 60 | an hour | a sandbox | `src/server/data/uploads.ts` | B92 |
| `mediaOverall` | 300 | a day | everyone | `src/server/data/uploads.ts` | B92 |

A seller's limit is also counted in `src/server/data/shops.ts` and, for a seller's move of an order, in `src/server/data/orders.ts`. An admin's is counted in each file that holds an admin's change: `users.ts`, `shops.ts`, `products.ts`, `reviews.ts`, `categories.ts`, `vouchers.ts` and `orders.ts`.

| Bound | Most | Of what | Enforced in | Decision |
|---|---|---|---|---|
| `sandboxesAlive` | 400 | sandboxes alive at once | `src/server/data/sandbox.ts` | B139 |
| `sandboxesAlivePerAddress` | 5 | sandboxes alive for one address | `src/server/data/sandbox.ts` | B15 |
| `sandboxHours` | 24 | hours a sandbox lives | `src/server/data/sandbox.ts` | N1 |
| `checkoutsPerSandbox` | 12 | checkouts in a sandbox's life | `src/server/data/checkout.ts` | B139 |
| `cartLines` | 8 | different products in a cart | `src/server/data/cart.ts` | B124 |
| `reviewsPerSandbox` | 30 | ratings in a sandbox's life | `src/server/data/reviews.ts` | B107 |
| `adminActionsPerSandbox` | 60 | lines of the audit log in a sandbox's life | `src/server/data/audit.ts` | B139 |
| `uploadsPerSandbox` | 6 | photographs a sandbox holds | `src/server/data/uploads.ts` | N3 |
| `shopsPerSandbox` | 8 | shops in a sandbox | `src/server/data/shops.ts` | B130 |
| `categoriesPerSandbox` | 20 | categories in a sandbox | `src/server/data/categories.ts` | B134 |
| `vouchersPerSandbox` | 20 | codes in a sandbox | `src/server/data/vouchers.ts` | B135 |
| `productsPerShop` | 20 | products in a shop | `src/server/data/products.ts` | B82 |
| `photosPerProduct` | 4 | photographs on a product | `src/server/data/products.ts` | B82 |
| `mostInStock` | 9999 | units of a product in stock | `src/server/data/products.ts` | B87 |

Design §7.3 gave checkout "20 an hour" and no bound for a sandbox's life. The numbers above are what the decisions say now; where a number changed more than once (checkouts 20, 6, 20, 12; shops 12, 8; admin actions 60, 40, 60), the last decision is the one named.

## What an address carries

Every address parameter comes from the public internet. None reaches a query as it was typed: a page hands it to the data layer as `unknown`, and the function's schema takes it or falls back to the first page, the first list or "not found".

- `e2e/launch.e2e.ts`: "every page of the site, handed made-up address parameters, answers a page and never an error: to nobody, and to a visitor in each of the three roles". All 29 pages, three made-up query strings each, four callers.
- `src/server/data/authz.matrix.test.ts`: the test of "What it takes" above hands the same kind of values to the 15 reads that take input.
- `e2e/boundaries.e2e.ts`: "a confirmation is shown to the visitor who ordered and to nobody else, is never marked for a shared cache, and a made-up id is a page, not an error".
- A slug is looked for in the catalogue the page already holds, never in a query (`src/server/data/index.ts`, the comment on `ownCatalog`); an id is held to the shape of a UUID first.

## Search engines, from the launch on

- `robots.txt` lets every crawler in and keeps it off `/api/` and `/healthz`. `/styleguide` says `noindex` in its own page. The sitemap lists the home page, the credits and the template's categories, shops and products, in both languages, and nothing else: `src/site.test.ts`, "the sitemap never lists an address that belongs to one visitor, and gives each page its other language". Planted: `sitemap-lists-a-visitors-page`, `search-engines-kept-out-after-launch`.
- A page of one visitor (cart, checkout, orders, the seller and admin areas, sign-in, register, search) and the page of an unknown address say `noindex` and name no canonical address: `e2e/launch.e2e.ts`, "%s asks not to be listed and names no address to list".
- A crawler cannot make a sandbox: that takes a POST from the site's own origin (row 1), so crawling costs the database nothing.

## Headers

One rule for every response in `next.config.ts`: a Content Security Policy that names only the site's own origin, `frame-ancestors 'none'`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, and HSTS for two years. **Known gap, as design §7.2 says:** inline scripts are allowed, because a nonce would make every page render for each request. What stands in for it: no typed text is ever drawn as HTML (F1), and `base-uri`, `form-action` and `object-src` are closed.

## Left open, with the reason

| What | Why it is left |
|---|---|
| Role taps, cart changes and a seller's saves are bounded by the minute, not for a sandbox's life. | Decision B139: with the database reclaiming space as Postgres does by default they hold; the storage figure on the host's dashboard, read monthly, is the check ([runbook](runbook.md#every-month)). |
| A page of one order for the admin. | The list shows what a cancel needs (review of pull request #28). A new page needs a new read with its matrix row, a page, its captures: not small, and not a boundary. |
| A trace kept for a failed end-to-end test. | One attempt in eleven failed once in pull request #28 with no cause found. A trace for every failed test would go to `qa-logs`, which never forgets; the failure has not been seen in the runs of this pull request. |
| The database role of the live site, and whether it could switch off the "only ever added" triggers of the ledger and the audit log. | No agent reads the host's settings (review of pull request #26, Low 7). No statement of the application does it. |
| The secrets of production: that they are set and long enough. | No agent reads a secret. The build stops when one is missing; the routes answer 401 to everyone when `CRON_SECRET` is short. |
