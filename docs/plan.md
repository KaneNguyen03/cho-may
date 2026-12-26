# Chợ Mây build plan

From an empty repository to a live site in 23 pull requests, numbered 0 to 22 in landing order. Each does one thing, shows a result, carries its own tests and names what it installs. The design is [design.md](design.md) (§ numbers point into it); the choices still open are N1 to N12 in [decisions.md](decisions.md).

PR 23 was added on 2026-12-26, when the owner approved its install (O3 in [decisions.md](decisions.md)). It stands outside the landing order: it needs only PR 13.

One builder works at a time on the shared host (the coordinator's call), so the landing order is the list order.

## Rules for every pull request

- **Three hands.** A builder builds it, an independent reviewer repeats its checks in a fresh clone and tries to break it, and the coordinator merges at the reviewed commit. Agents never merge, deploy or read a secret.
- **Title** is `type(scope): subject`, and a plan pull request's title is exactly the one below.
- **Size.** Aim for 600 changed lines, not counting the lockfile, generated migration files, seed data and images. A section that expects more says so.
- **Scope.** Only the paths in its section. A test file beside a listed file counts as listed, and so does the lockfile when `package.json` changes. Anything else is named in the description with its reason.
- **Installs.** A section's "Installs" line is the complete list of new dependencies. Approving this plan approves those, for that pull request only. Anything else: the agent asks first.
- **GitHub writes.** Approving this plan names these and no others: the builder pushes its branch, opens one draft pull request and pushes follow-up commits to it; builder and reviewer save logs and screenshots to the `qa-logs` branch (from PR 2); the reviewer posts one review. Anything else: the agent asks first.
- **Checks have two parts, and both must pass:** the automated ones in CI, and a live run on the built app that starts from `npm run db:reset`. The builder does the live run, the reviewer repeats it, and the description records it.
- **Screens.** A section marked "Screens" delivers captures at 390 × 844 first and 1440 × 900 second, embedded in the description, of every screen and new state it changes. Where look A shows that screen, the capture is compared with `design/looks/shots/` and each difference is listed as content, intended or defect; no defect may remain.
- **Kept logs.** Every CI run's reports go to `qa-logs` automatically; live-run and review logs go there by script (from PR 2).
- **No comments in code** beyond the allowed kinds (design §9.5). **No name, colour, layout, icon, photo or copy of a real marketplace. Nothing paid.**
- **Load.** Builds, test suites and browsers start only when the host's 1-minute load is 4 or lower.
- **A decision for the owner** is anything that publishes under his name, changes what the public can do on the site, deletes something or cannot be undone. A builder who meets one stops and reports it; it is never assumed.

## Where the owner acts

| When | What he does | Why then |
|---|---|---|
| Before PR 1 | Answers N6 (licence); lets the look-variants pull request (#1) merge | PR 1 adds the licence file and copies the hero photo from `design/looks/img` |
| Before PR 2 merges | Protects `main` (pull request and green checks required) and `qa-logs` (no force-push, no deletion), or tells the coordinator to | Repository settings are not an agent's to change |
| Before PR 3 | Answers N1 (private sandbox per visitor) | PR 3 builds every table around that answer |
| Before PR 5 | Answers N5 (language) | PR 5 puts the language into every address |
| Before PR 6 | Answers N7 (live on merge, or by hand), N8 (preview deployments) and N12 (region) | They go into `vercel.json` and into the database he creates |
| At PR 6 | Creates the Neon project, imports the repository into Vercel, links them, sets two secrets, redeploys | First deploy: read-only and hidden from search engines |
| Before PR 10 merges | Says go | It is the first merge after which a stranger can write data, inside their own sandbox as N1 decided |
| Before PR 11 | Answers N2 (registration) and N4 (sign-in method) | PR 11 builds it |
| Before PR 18 | Answers N3 (uploads); if yes, creates one private Blob store | PR 18 builds it |
| At PR 22 | Answers N9 (address), N10 (search engines) and N11 (his name on the site) | Launch |
| Monthly | Looks at Vercel → Usage and at the Neon project's Monitoring page | Past a free-tier limit a feature stops for the rest of the month |

### The owner's steps at PR 6

Labels are as the documentation gave them on 2026-12-17. If a screen differs, stop and ask rather than guess. Agents take no part in this and never see a value typed here.

1. **Neon.** Sign in at `console.neon.tech`. Create a project named `cho-may`: Postgres 18 (the default), the region chosen in N12, the Free plan. No card is asked for.
2. **Neon, optional.** In the project's **Edit compute** panel set the maximum size to the smallest, 0.25, so the month's free hours last longest.
3. **Vercel.** Open `vercel.com/new`, choose **Import Git Repository**, give Vercel's GitHub app access to `cho-may` only, and import it. Press **Deploy**. This first build fails on purpose with "DATABASE_URL is not set"; that is expected.
4. **Link them.** In the Neon Console open **Integrations**, press **Add** under Vercel, then **Install from Vercel Marketplace**, **Install**, choose **Link Existing Neon Account** and **Continue**. Give it the `cho-may` Vercel project only. In **Integrate Neon** pick the Vercel project, the Neon project, its default branch, database and role. Leave **Create a branch for your development environment** off, leave **Automatically delete obsolete Neon branches** on, press **Connect**, then **Done**.
5. **Check.** In Vercel, **Settings → Environment Variables** now lists `DATABASE_URL` and `DATABASE_URL_UNPOOLED` for Production.
6. **Two secrets.** On the same page add `CRON_SECRET` and `IP_HASH_SECRET`, Production only, each a random string of at least 32 characters made on your own machine (for example `openssl rand -base64 32`). **Save** each.
7. **Redeploy.** **Deployments**, the newest one, the ⋯ menu, **Redeploy**. When it finishes, open the address on your phone.
8. **Only if N7 is "by hand".** **Settings → Environments → Production → Branch Tracking**, turn off **Auto-assign Custom Production Domains**. From then on a merge builds, and you press **Promote** to put the build live.
9. **Worth knowing.** Vercel's terms let it use Hobby-plan content for model training unless you opt out in the account's settings. Uninstalling the Neon integration does not delete the database.

### The owner's steps at PR 18 (only if N3 allows uploads)

In the Vercel project open **Storage**, create a **Blob** store with **Private** access, connect it to the project for Production, and redeploy. If N3 is "no uploads", do nothing: the upload route stays off.

## The list

| # | Title | Depends on | Screens |
|---|---|---|---|
| 0 | `docs: design and plan` (this one) | — | |
| 1 | `chore(repo): Next.js skeleton, look A tokens and CI` | 0, #1, N6 | yes |
| 2 | `chore(harness): agent rules, guards and kept test logs` | 1 | |
| 3 | `feat(db): catalogue schema, local Postgres and the template seed` | 1, **N1** | |
| 4 | `feat(ui): design system from look A` | 1 | yes |
| 5 | `feat(shop): app shell, languages and the home page` | 3, 4, N5 | yes |
| 6 | `chore(deploy): Vercel configuration and the first deploy` | 5, N7, N8, N12, **owner** | yes |
| 7 | `feat(catalog): the full seed with licensed photos and a credits page` | 5 | yes |
| 8 | `feat(shop): category, shop and product pages` | 7 | yes |
| 9 | `feat(search): product search without diacritics` | 8 | yes |
| 10 | `feat(sandbox): a private demo sandbox for every visitor` | 9, **owner's go** | |
| 11 | `feat(auth): sessions, demo roles, register and sign in` | 10, N2, N4 | yes |
| 12 | `feat(cart): cart` | 11 | yes |
| 13 | `feat(domain): pricing, vouchers and order states with the golden set` | 1 | |
| 14 | `feat(orders): order tables and the checkout transaction` | 12, 13 | |
| 15 | `feat(checkout): checkout page and the end-to-end harness` | 14 | yes |
| 16 | `feat(orders): buyer orders, cancel and voucher codes` | 15 | yes |
| 17 | `feat(seller): shop profile, products and stock` | 11 | yes |
| 18 | `feat(media): product photo upload` | 17, N3, **owner** if uploads are on | yes |
| 19 | `feat(orders): seller order handling and buyer reviews` | 16, 17 | yes |
| 20 | `feat(admin): admin area, users and the audit log` | 11 | yes |
| 21 | `feat(admin): moderation, categories, vouchers and orders` | 19, 20 | yes |
| 22 | `chore(launch): trust-boundary review, README and launch` | 18, 21, N9, N10, N11, **owner** | yes |
| 23 | `test(domain): enforce 95 % line coverage of src/domain in CI` | 13, O3 | |

By phase: foundations (1 to 4), a live read-only shop (5 to 9), the sandbox and accounts (10 and 11), buying (12 to 16), selling (17 to 19), administering (20 and 21), launch (22). The site is on the internet from PR 6, so every later merge can be seen on a phone the same day.

**If the owner chooses otherwise.** N1 "one shared market": PR 10 becomes a timed reset of the whole database and `sandbox_id` is dropped from PR 3 on. N5 "Vietnamese only": PR 5 drops the English dictionary and the language in the address. N3 "no uploads": PR 18 ships with the route switched off and no Blob store. N2 "no registration": PR 11 drops the two forms and PR 17's "open a shop" starts from the demo buyer.

---

## PR 1 — `chore(repo): Next.js skeleton, look A tokens and CI`

- **May touch:** `package.json`, the lockfile, `.nvmrc`, `.gitignore`, `.editorconfig`, `tsconfig.json`, `next.config.ts`, `eslint.config.mjs`, `postcss.config.mjs`, `vitest.config.ts`, `src/app/{layout.tsx,page.tsx,globals.css}`, `src/app/healthz/route.ts`, `public/hero-cho.jpg` (copied from `design/looks/img`), `docs/{credits.md,README.md}`, `LICENSE`, `README.md`, `AGENTS.md`, `CLAUDE.md`, `.github/workflows/ci.yml`.
- **Installs:** `next`, `react`, `react-dom`, `typescript`, `@types/node`, `@types/react`, `@types/react-dom`, `tailwindcss`, `@tailwindcss/postcss`, `eslint`, `eslint-config-next`, `vitest`.
- **Change:** an app that installs, lints, typechecks, tests and builds. One page: the "Chợ Mây" wordmark in Fraunces, the hero photograph in its arch, one line saying the market is being set up. The ten colour tokens (design §8.2) and the response headers (§7.2). CI with `lint`, `typecheck`, `unit`, `build` and `audit`. If Next.js rejects TypeScript 7 or ESLint 10, step back one major version and say so.
- **Visible result:** `npm run dev` shows the page; `GET /healthz` answers `ok`.
- **Checks:** a test reads the tokens and fails when a text pair is under 4.5:1. Live: fresh clone, `npm ci`, `npm run dev`; fonts come from the site's own origin; the headers are present.
- **Screens:** the page.

## PR 2 — `chore(harness): agent rules, guards and kept test logs`

- **May touch:** `AGENTS.md`, `CLAUDE.md`, `.claude/**`, `scripts/{guards,qa}/**`, `scripts/wait-for-load.sh`, `.github/workflows/{guards.yml,test-logs.yml}`, `.gitleaks.toml`, `evals/planted/**`, `docs/process/{pipeline.md,plan-scope.json}`, `docs/quality/README.md`, `docs/README.md`, `package.json`.
- **Installs:** none from npm. CI downloads `gitleaks` 8.30.1, checked against its published checksum; the host already has it.
- **Change:** the rules every agent loads. The agent guard (design §9.4). Four short procedures: build a plan pull request, review one, answer a review, capture screens. The guards `pr-title`, `plan-scope`, `no-comments`, `secrets`, `brand`, `deps` and `doc-links`, each with a self-test. The planted-defect runner and its first case. A workflow that copies every CI run's reports to the orphan branch `qa-logs`, and one script that saves a live-run or review log and its screenshots there. Expect about 1,000 lines, mostly self-tests; the description says so.
- **GitHub writes this adds:** creating `qa-logs`, and pushes to it by CI and by that script.
- **Visible result:** a session in the repository is refused a merge, a deploy and a read of `.env.local`; a comment in code or a wrong title turns a pull request red; after a CI run its reports are under `qa-logs`.
- **Checks:** each guard passes and fails on its fixtures. Live: try the seven forbidden actions and three allowed ones; after merge, find this run's folder on `qa-logs`.
- **Owner or coordinator:** protect `main` and `qa-logs`.

## PR 3 — `feat(db): catalogue schema, local Postgres and the template seed`

- **May touch:** `src/server/db/**`, `drizzle.config.ts`, `seed/**`, `infra/compose.dev.yml`, `scripts/docker.sh`, `scripts/guards/migrations.*`, `.env.example`, `src/app/api/ready/route.ts`, `.github/workflows/ci.yml`, `package.json`.
- **Installs:** `drizzle-orm`, `drizzle-kit`, `pg`, `@types/pg`, `zod`. On the host, the `postgres:18` Docker image, pulled once.
- **Change:** the tables `sandboxes`, `users`, `shops`, `categories`, `products` and `product_images` with composite keys and the constraints of design §5.2. A check that stops the app at start when a variable is missing and names it. A seed that writes the template idempotently: 8 categories, 3 shops, the 18 products whose photographs exist, the three demo accounts. `npm run db:up`, `db:migrate`, `db:seed`, `db:reset`. The `integration` CI job and the `migrations` guard.
- **Visible result:** `npm run db:reset` prints the row counts; `/api/ready` answers 200, and 503 with the database stopped.
- **Checks:** the database refuses negative stock, a deal price at or above the price, and a product pointing at a shop in another sandbox. Seeding twice changes nothing. Migrations applied to an empty database match the schema. Live: run it from an agent session without the `docker` group, so the script's fallback is used.

## PR 4 — `feat(ui): design system from look A`

- **May touch:** `src/ui/**`, `src/app/{globals.css,layout.tsx}`, `src/app/styleguide/**`, `vitest.config.ts`, `package.json`.
- **Installs:** `@testing-library/react`, `@testing-library/dom`, `jsdom`.
- **Change:** the type, space and shape tokens (design §8.3, §8.4); both fonts through `next/font`. The components used before the cart: buttons, field, select, checkbox, radio, quantity stepper, price, badges, product card, deal card, category chip, header, footer, breadcrumbs, pagination, tabs, empty state, alert, skeleton, stars. A `/styleguide` page showing each in each state. Later components arrive with their first user. Expect about 900 lines.
- **Visible result:** `/styleguide`.
- **Checks:** the contrast test covers every pair of §8.2. Each component renders each state. At 390 px every control measures at least 44 × 44 and shows the focus ring.
- **Screens:** the style guide; header, product card and deal card compared with look A.

## PR 5 — `feat(shop): app shell, languages and the home page`

- **May touch:** `src/app/[locale]/{layout.tsx,page.tsx}`, `src/proxy.ts`, `src/i18n/**`, `src/features/home/**`, `src/server/data/{index.ts,catalog.ts}`, `src/domain/time.ts`, `next.config.ts`, `eslint.config.mjs`.
- **Installs:** none.
- **Change:** addresses that carry the language, the two dictionaries and the test that their keys match. The home page of look A from the template's rows: category row, hero, "Chợ chớp" with its countdown to midnight in Vietnam, new arrivals. The catalogue query cached for the template (design §6.3). The lint rules that keep the database client inside the data layer.
- **Visible result:** the home page of look A, with real rows, in Vietnamese and English.
- **Checks:** the countdown at 23:59:59 and 00:00:00 Vietnam time; key parity; home queries return only active products of active shops. Live: a second anonymous request runs no database query.
- **Screens:** home in Vietnamese at both sizes, full page; home in English on the phone. Compared with look A's shots.

## PR 6 — `chore(deploy): Vercel configuration and the first deploy`

- **May touch:** `vercel.json`, `package.json`, `scripts/build/**`, `src/server/db/client.ts`, `src/app/robots.ts`, `next.config.ts`, `docs/runbook.md`, `.env.example`.
- **Installs:** `@vercel/functions`.
- **Change:** `vercel.json`: only `main` deploys (unless N8 says otherwise), and the region from N12. The Vercel build: stop with "DATABASE_URL is not set" when it is missing, otherwise migrate over the direct connection, write the template, build. The connection pool handed to Vercel as Neon's guide describes. Search engines told to stay away until launch. `docs/runbook.md`: the owner's steps, where to read usage, how to bring the site up elsewhere.
- **Visible result:** once the owner has done his steps, the home page is on the internet.
- **Checks:** the build script exits non-zero and names the variable when it is missing, and runs end to end against the local database. Live, on the public address: the page loads on a phone; `/api/ready` answers 200; the response says no indexing; a push to another branch creates no deployment.
- **Screens:** the live home page at phone size.
- **Owner:** the steps at PR 6. No agent deploys; with N7 "on merge", the coordinator's merge is what puts each later change live.

## PR 7 — `feat(catalog): the full seed with licensed photos and a credits page`

- **May touch:** `public/catalog/**`, `seed/**`, `docs/credits.md`, `scripts/images/**`, `scripts/guards/{credits,image-budget}.*`, `src/app/[locale]/credits/**`, `src/ui/Footer*`, `src/i18n/**`, `package.json`.
- **Installs:** `sharp` (the image script now, uploads in PR 18).
- **Change:** about 30 more photographs under CC0, public domain or CC BY, each looked at for brand marks and faces; every photograph cut to 400 and 800 px WebP by one script. The seed grows to 48 products in 8 categories and 6 shops, in both languages, with a few delivered orders' worth of history. A credits page and its footer link. The `credits` and `image-budget` guards.
- **Outside requests:** only to the photo source, slowly and under a generic client name; nothing of the owner's in any request.
- **Visible result:** 48 real products on the home page; `/credits`.
- **Checks:** every catalogue file has a credit row and every row a file; no file over its limit; 48 products each with an existing photo.
- **Screens:** home and credits on the phone, and a contact sheet of the new photographs so the owner can veto any.

## PR 8 — `feat(shop): category, shop and product pages`

- **May touch:** `src/app/[locale]/{c,shop,p}/**`, `src/features/{catalog,product}/**`, `src/server/data/catalog.ts`, `src/ui/{Gallery,FilterSheet}*`, `src/i18n/**`.
- **Installs:** none.
- **Change:** category and shop listings with sort, filters and pages, all from validated address parameters; the product page with its gallery; a proper not-found page.
- **Visible result:** every product is reachable from the home page in two taps.
- **Checks:** each sort and filter; page bounds; a nonsense parameter falls back or gives not found, never an error.
- **Screens:** category with the filter sheet open, product and shop on the phone; category and product on the desktop.

## PR 9 — `feat(search): product search without diacritics`

- **May touch:** `src/domain/text.ts`, `src/server/db/**`, `seed/**`, `src/server/data/search.ts`, `src/app/[locale]/search/**`, `src/features/search/**`, `src/ui/Header*`, `evals/golden/search.json`, `evals/planted/**`, `src/i18n/**`.
- **Installs:** none (`pg_trgm` is a Postgres extension enabled by a migration).
- **Change:** text folding, the folded title column, search with the listing's sort and filters, the header's search box wired up.
- **Visible result:** "ca phe" finds "Cà phê"; "ca fe" still does.
- **Checks:** folding of every Vietnamese vowel with every tone, and of đ; the golden search cases; a planted defect that stops folding the query must fail them.
- **Screens:** results and the empty result on the phone.

## PR 10 — `feat(sandbox): a private demo sandbox for every visitor`

- **Gate:** the owner's go. After this merge a stranger can write data, inside their own sandbox only.
- **May touch:** `src/server/data/{sandbox.ts,limits.ts,catalog.ts}`, `src/server/db/**`, `src/app/api/cron/cleanup/route.ts`, `vercel.json`, `evals/planted/**`, `docs/quality/README.md`.
- **Installs:** none.
- **Change:** create a sandbox by copying the template in one transaction with timestamps shifted; expire it after 24 hours; delete expired ones daily (a scheduled route that checks `CRON_SECRET`) and whenever a new one is made. The rate limiter and one file holding every limit of design §7.3, with the search limit applied. A test helper that calls any data-layer read as an actor of another sandbox.
- **Visible result:** a report in the description: rows and bytes per sandbox, time to create one, and the alive-at-once cap that follows.
- **Checks:** a copy has the template's counts; a row pointing across sandboxes is refused; an expired sandbox cannot be reached; clean-up removes only expired ones; each limit window; the clean-up route answers 401 without the secret. Planted defects: drop the sandbox filter from the catalogue query; skip the expiry check.

## PR 11 — `feat(auth): sessions, demo roles, register and sign in`

- **May touch:** `src/server/auth/**`, `src/server/db/**`, `src/server/data/**` (the actor argument, `users.ts`, `authz.matrix.test.ts`), `src/features/{demo,account}/**`, `src/ui/DemoBar*`, `src/app/[locale]/{layout.tsx,sign-in,register}/**`, `evals/planted/**`, `src/i18n/**`.
- **Installs:** none.
- **Change:** the session cookie and `getActor()` of design §6.4. "Enter as buyer, seller or admin" (which creates the sandbox on first use), role switch, start over, time left. Register, sign in and sign out with scrypt, the limits of §7.3 and the same answer whether or not the email exists. The authorisation matrix and its registry, which fails on a mutation it does not list. Expect about 800 lines.
- **Visible result:** one tap makes the visitor a buyer, another the seller of the same sandbox; they can also register a second buyer and sign in as them.
- **Checks:** the cookie's attributes; only a hash is stored; switching issues a new token; an expired or suspended session is refused; an email already used in this sandbox is refused and accepted in another; both sign-in paths do the same work; matrix rows for every mutation so far. Planted defects: compare the password as plain text; skip the sign-in limit.
- **Screens:** home with the demo bar in each role, the "demo is full" state, and both forms with an error, on the phone; one of each on the desktop.

## PR 12 — `feat(cart): cart`

- **May touch:** `src/server/db/**`, `src/server/data/cart.ts`, `src/features/{cart,product}/**`, `src/app/[locale]/cart/**`, `src/ui/Header*`, `src/i18n/**`.
- **Installs:** none.
- **Change:** add, change and remove; the cart page grouped by shop; the count in the header.
- **Visible result:** a product goes into the cart and the header count changes.
- **Checks:** quantity 1 to 10 and never above stock; an inactive product and a seller's own product are refused; matrix rows.
- **Screens:** product page after adding, cart with two shops, empty cart on the phone; cart on the desktop.

## PR 13 — `feat(domain): pricing, vouchers and order states with the golden set`

- **May touch:** `src/domain/**`, `evals/golden/pricing.json`, `evals/planted/**`.
- **Installs:** none.
- **Change:** the pure rules of design §5.3 and at least 40 golden carts.
- **Visible result:** a test report listing each cart with its totals, and the full state table.
- **Checks:** the golden carts; every order-state pair for every role; a seeded loop of 10,000 random carts in which allocations sum exactly and are never negative; line coverage of `src/domain` at least 95 %. Planted defects: free shipping one đồng early; the allocation's remainder dropped.

## PR 14 — `feat(orders): order tables and the checkout transaction`

- **May touch:** `src/server/db/**`, `src/server/data/{checkout,orders,wallet,address}.ts`, `seed/**`, `evals/planted/**`.
- **Installs:** none.
- **Change:** `addresses`, `checkouts`, `orders`, `order_items`, `order_events`, `wallet_entries`; the transaction of design §5.4; seeded wallets of 2.000.000 ₫.
- **Visible result:** a script places an order from the demo buyer's cart and prints the orders, the stock before and after, and the wallet ledger.
- **Checks:** the constraints refuse a wrong total. Two checkouts for the last unit: one order, stock 0. A repeated idempotency key returns the first result. A short wallet is refused and nothing is written. Planted defects: remove the row lock; skip the stock check.

## PR 15 — `feat(checkout): checkout page and the end-to-end harness`

- **May touch:** `src/app/[locale]/checkout/**`, `src/features/checkout/**`, `src/ui/CheckoutSteps*`, `e2e/**`, `playwright.config.ts`, `.github/workflows/ci.yml`, `package.json`, `src/i18n/**`.
- **Installs:** `@playwright/test` at 1.65.1 (it matches the browser already on the host; CI fetches its own), `@axe-core/playwright`.
- **Change:** the checkout page (address, cash on delivery or the demo wallet, summary by shop, place order) and the confirmation. The `e2e` CI job.
- **Visible result:** a visitor buys from two shops and sees two orders.
- **Checks:** end to end at both sizes: browse, search, add, check out by cash and by wallet. A POST from another origin is refused. An axe scan of home, product, cart and checkout finds nothing serious.
- **Screens:** checkout, the short-wallet error and the confirmation on the phone; checkout on the desktop.

## PR 16 — `feat(orders): buyer orders, cancel and voucher codes`

- **May touch:** `src/app/[locale]/orders/**`, `src/features/{orders,checkout}/**`, `src/ui/{Timeline,StatusBadge,Dialog}*`, `src/server/db/**`, `src/server/data/{orders,vouchers,checkout}.ts`, `seed/**`, `evals/golden/pricing.json`, `evals/planted/**`, `e2e/**`, `src/i18n/**`.
- **Installs:** none.
- **Change:** the order list by status, the detail with its timeline, cancel. `vouchers` and `voucher_redemptions`, the code field at checkout, and the discount shared across the checkout's orders.
- **Visible result:** a code takes 10 % off a two-shop checkout and each order shows its share; the buyer cancels one and sees the stock and the wallet return.
- **Checks:** cancel restores stock and refunds the wallet, and is refused once shipped; another buyer's order is not found. Each reason a code is refused; two buyers and one remaining use: one succeeds; the orders' discounts sum to the voucher's. Planted defect: let `used_count` pass the limit.
- **Screens:** order list, detail, the cancel dialog, checkout with a code applied and with one refused, on the phone; order list on the desktop.

## PR 17 — `feat(seller): shop profile, products and stock`

- **May touch:** `src/app/[locale]/seller/**`, `src/features/seller/**`, `src/server/data/{shops,products}.ts`, `src/ui/List*`, `evals/planted/**`, `e2e/**`, `src/i18n/**`.
- **Installs:** none.
- **Change:** the seller area's frame; the shop profile; "open a shop" for a buyer, which waits for an admin. Products: list, create, edit, hide and delete, photographs chosen from the library, stock and deal price. Expect about 800 lines.
- **Visible result:** the demo seller edits the shop and creates a product, which shows as waiting for approval.
- **Checks:** seller B cannot touch seller A's shop or products; a changed title sends an active product back to pending, a changed price does not; a product with orders is hidden, not deleted; a pending shop's products are not listed. Planted defect: drop the ownership check.
- **Screens:** seller home, profile form, product list, the product form with the library open and with an error, on the phone; product list on the desktop.

## PR 18 — `feat(media): product photo upload`

- **Gate:** N3 answered.
- **May touch:** `src/server/media/**`, `src/app/api/{upload,media}/**`, `src/features/seller/**`, `src/server/db/**`, `src/app/api/cron/cleanup/route.ts`, `evals/golden/uploads/**`, `evals/planted/**`, `.env.example`, `docs/runbook.md`, `src/i18n/**`.
- **Installs:** `@vercel/blob`. (`sharp` came in PR 7.)
- **Change:** the upload path of design §6.5 with its two stores, the quotas, deletion with the sandbox, and the switch that turns it off.
- **Visible result:** the seller adds their own photograph to a product; nobody outside that sandbox can fetch it.
- **Checks:** each hostile file in the golden set gets its expected refusal. An accepted file is stored re-encoded with no metadata. Another sandbox gets "not found" for it. The quotas. With the switch off the route is absent and the form shows only the library. Planted defects: trust the file's declared type; skip the sandbox check when serving.
- **Screens:** the upload control idle, sending, refused and done, on the phone.
- **Owner:** the steps at PR 18, only if uploads are on.

## PR 19 — `feat(orders): seller order handling and buyer reviews`

- **May touch:** `src/app/[locale]/seller/orders/**`, `src/features/{seller,orders,product}/**`, `src/server/db/**`, `src/server/data/{orders,reviews}.ts`, `seed/**`, `evals/planted/**`, `e2e/**`, `src/i18n/**`.
- **Installs:** none.
- **Change:** the seller's orders by status with confirm, ship, deliver and cancel with a reason. The review form on a delivered item; reviews and the average on the product page.
- **Visible result:** the seller ships an order, the buyer's timeline moves, and the buyer rates what arrived.
- **Checks:** every allowed and refused move through the real function; seller B is refused; a cash order becomes paid on delivery. A review only for a delivered item, only once, never for one's own shop; the average and count change in the same transaction. Planted defect: allow a review before delivery.
- **Screens:** seller order list, detail with its actions, the reason dialog, the review form and a product page with reviews, on the phone; seller order list on the desktop.

## PR 20 — `feat(admin): admin area, users and the audit log`

- **May touch:** `src/app/[locale]/admin/**`, `src/features/admin/**`, `src/server/data/{users,audit}.ts`, `src/server/db/**`, `evals/planted/**`, `src/i18n/**`.
- **Installs:** none.
- **Change:** the admin area's frame; the user list with suspend and reactivate; the audit log.
- **Visible result:** the admin suspends the demo buyer, who is signed out at once.
- **Checks:** a suspended user's session and sign-in are refused; an admin cannot suspend themselves; every admin mutation in the registry writes an audit row, and one that does not fails the test; anyone else gets "not found" for `/admin`.
- **Screens:** admin home, users, the suspend dialog and the audit log on the phone; users on the desktop.

## PR 21 — `feat(admin): moderation, categories, vouchers and orders`

- **May touch:** `src/app/[locale]/admin/{shops,moderation,categories,vouchers,orders}/**`, `src/features/admin/**`, `src/server/data/{shops,products,reviews,categories,vouchers,orders}.ts`, `e2e/**`, `src/i18n/**`.
- **Installs:** none.
- **Change:** approve, reject and suspend shops; the queue of pending products with approve, reject with a reason and take down; hide a review. Create, rename and reorder categories; create and disable vouchers; see every order and cancel one not yet delivered. Expect about 900 lines.
- **Visible result:** the whole loop in one sandbox: the seller lists a product, the admin approves it, the buyer buys it with a voucher the admin made, the seller ships it, the buyer reviews it.
- **Checks:** that loop end to end at both sizes. A suspended shop's products leave listings, search and carts, and checkout refuses them. A category with products cannot be deleted. A disabled code is refused at checkout. An admin's cancel refunds and restocks.
- **Screens:** the moderation queue, a product under review with its reason field, shops, categories, the voucher form and orders, on the phone; the queue on the desktop.

## PR 22 — `chore(launch): trust-boundary review, README and launch`

- **Gate:** N9, N10 and N11 answered.
- **May touch:** `docs/{security.md,architecture.md,runbook.md,README.md}`, `docs/shots/**`, `README.md`, `src/app/{robots.ts,sitemap.ts}`, `src/ui/Footer*`, `src/i18n/**`, `evals/planted/**`, `e2e/**`, and any file a finding needs, each named in the description.
- **Installs:** none.
- **Change:** walk design §7.1 row by row against the code and write the proof for each row in `docs/security.md` (a test's name, or a file and line); fix what is found, with a planted defect for each fix. Confirm that every mutation has matrix rows, a schema, its limit and, for admin actions, an audit row, and that the limits in code match design §10. Then the README for someone with thirty seconds: what it is, the live link, four phone screenshots, how to try each role, one diagram, how quality is held, and measured numbers. The architecture as built. Search engines and the footer credit as N10 and N11 say.
- **Visible result:** a proof in every row of `docs/security.md`; the repository's front page sells the work; the site is launched.
- **Checks:** all of CI; `npm audit` shows nothing high; `doc-links`. Live on the public site at phone size: every journey once more, in both languages.
- **Screens:** the README's four screenshots.
- **Owner:** adds the custom address if N9 says so (Vercel **Settings → Domains**, and one DNS record at his registrar), then says "launch".

## PR 23 — `test(domain): enforce 95 % line coverage of src/domain in CI`

- **Gate:** O3 answered: the owner approved the install on 2026-12-26.
- **May touch:** `package.json`, the lockfile, `evals/planted/**`, `docs/quality/README.md`, `src/app/[locale]/page.test.ts`.
- **Installs:** `@vitest/coverage-v8` at 5.1.2, the version of the installed Vitest, as a dev dependency.
- **Change:** `npm test`, which is the `unit` check, measures the line coverage of `src/domain` with Vitest and fails under 95 %. It is the check of PR 13 that merged without being enforced. It also repairs the test of the built app in `src/app/[locale]/page.test.ts` that fails about one run in 64, found while this entry was written (the coordinator's call of 2026-12-26): the session token it makes nobody's stays valid when it already starts with `-`.
- **Visible result:** the log of `unit` lists every file of `src/domain` with its coverage.
- **Checks:** `unit` passes on the rules as they are and fails when a file of `src/domain` loses its tests. The token that test makes nobody's differs from the issued one whatever its first character, and the old line is shown failing on a token that starts with `-`. Planted defect: the tests of one domain file no longer run.
