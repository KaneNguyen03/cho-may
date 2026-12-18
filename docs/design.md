# Chợ Mây design

For an engineer or a recruiter who has never seen the project, and for the owner to approve. Read it with [the plan](plan.md) (the build order) and [the decisions](decisions.md) (what is settled and what still needs the owner). Versions and free-tier numbers were read from the official documentation on 2026-12-17 and are linked where they are used; section 12 lists them in one place.

Everything here is a proposal with its reason unless it is marked as decided in `decisions.md`. Where a proposal rests on a choice only the owner can make, it says so and points at the entry (N1 to N12).

## 1. What it is and why

Chợ Mây is a small Vietnamese marketplace: many small shops sell, buyers browse and order, sellers run their shop, admins keep the market clean. It is a portfolio piece. A recruiter opens the link on a phone, sees a real-looking shop in seconds, and can act as buyer, seller and admin without creating an account. An engineer opens the repository and finds a system small enough to read in an evening, with its rules tested and its boundaries explained.

That purpose drives three choices that would be wrong for a real business and are right here:

- **Money is simulated.** Cash on delivery and a demo wallet. No payment provider, no cost, no risk.
- **Every visitor gets a private copy of the market** (section 4). Nothing a stranger types or uploads is ever shown to another visitor, so the site cannot be defaced under the owner's name.
- **It must stay free.** Vercel Hobby and Neon Free have hard monthly limits; the design keeps anonymous traffic away from the database and bounds everything a visitor can create (section 10).

## 2. Goals, non-goals, anti-goals

**Goals**

1. A visitor completes a real loop in under two minutes with no sign-up: find a product, buy it, switch to the seller and ship it, switch to the admin and moderate something.
2. All three roles exist in the first version, each with a complete, honest slice (section 3).
3. The rules that matter are correct and proven: money adds up, stock never goes below zero, a role can do only what it should, one visitor can never read or change another's data.
4. The look is A "Mây Tre" from `design/looks/a`, phone first, with real freely licensed photographs from the first page.
5. Quality is held by machines, not by memory: a golden dataset, guards, CI, an independent review of every pull request, and the log of every test run kept.
6. The site runs at zero cost and degrades politely when a free-tier limit is reached.

**Non-goals** (left out of v1 on purpose; section 3.4 lists them plainly)

- A business. No real payments, shipping, tax, invoices, payouts or customer support.
- Scale. A sandbox holds about 50 products; nothing is tuned for millions of rows.
- Persistent accounts. Accounts live inside a visitor's sandbox and expire with it.
- A mobile app, offline mode, dark mode, analytics.

**Anti-goals** (things the project must never do)

- Look or read like Shopee, Lazada, Tiki, TikTok Shop or any real marketplace: no name, logo, colour, layout, icon, photo or copy of theirs.
- Cost money, or need a card on file anywhere.
- Let a stranger publish text or images that another visitor sees.
- Let an agent deploy, merge, read a secret, install something unasked, or write to GitHub beyond what its task names.
- Carry AI-generated or placeholder imagery.
- Carry code comments beyond the allowed kinds (section 9.5).

## 3. Scope by role

A user has one role: buyer, seller or admin. A seller can do everything a buyer can, except buy from or review their own shop. An admin does not shop.

### 3.1 Buyer

| Area | In v1 |
|---|---|
| Browse | Home page (categories, hero, "Chợ chớp" deals, new arrivals), category pages with sort (newest, price, best selling, rating) and filters (price range, in stock, rating), shop pages |
| Search | By keyword, tolerant of missing diacritics ("ca phe" finds "Cà phê") and small typos; same sort and filters |
| Product page | Photos, price and deal price, stock, description, shop card, rating and reviews |
| Cart | Add, change quantity, remove; grouped by shop; at most 10 of one product and never more than stock |
| Checkout | One saved address (recipient, phone, address line, province); payment by cash on delivery or the demo wallet; one voucher code; one order per shop, created together |
| Orders | List by status, detail with a status timeline, cancel before the order ships |
| Reviews | One review (1 to 5 stars and up to 500 characters) per delivered item |
| Vouchers | Enter a code at checkout; the page lists the codes currently valid |
| Account | Register and sign in with email and password inside the sandbox; one-click demo buyer |

### 3.2 Seller

| Area | In v1 |
|---|---|
| Shop | Open a shop (a buyer becomes a seller once an admin approves), edit name, description, province and shop picture |
| Products | Create, edit, hide and delete; title, description, category, price, optional deal price, stock, up to 4 photos |
| Photos | Choose from the built-in licensed library, or upload (section 6.5; upload on the public site is decision N3) |
| Moderation | A new product, or a change to its title, description or photos, waits for admin approval; price and stock changes apply at once |
| Stock | Set stock; orders reduce it and cancellations return it |
| Orders | List by status; confirm, mark shipped, mark delivered, or cancel with a reason |

### 3.3 Admin

| Area | In v1 |
|---|---|
| Users | List and search; suspend and reactivate (a suspended user is signed out and cannot sign in) |
| Shops | Approve or reject new shops; suspend a shop, which hides its products |
| Moderation | Queue of pending products: approve, or reject with a reason; take down an active product; hide a review |
| Categories | Create, rename, reorder; a category that still has products cannot be deleted |
| Vouchers | Create and disable codes: percentage with a cap or a fixed amount, minimum spend, validity dates, total and per-user limits |
| Orders | See every order; cancel one that has not been delivered |
| Audit log | Every admin action is recorded with who, what, the target and the time |

### 3.4 Left out of v1

Said plainly, so nobody looks for them:

- **Chat** between buyer and seller, and notifications of any kind (email, push, in-app).
- **Real payment**: no card, bank transfer, QR or e-wallet provider.
- **Real shipping**: no carrier, no tracking number, no shipping-fee table. The fee is one flat rule (section 5.3).
- **Product variants** (size, colour): a product has one price and one stock figure.
- Wishlists, following a shop, recommendations, recently viewed.
- Returns, refunds after delivery, disputes.
- Shop-owned vouchers, voucher collecting, loyalty points.
- Seller statistics and admin dashboards beyond simple counts.
- Several saved addresses; districts and wards.
- Email of any kind, so no email verification and no password reset.
- Social sign-in, two-factor sign-in, persistent accounts (decisions N2 and N4).
- Dark mode, a mobile app, offline use, analytics.

## 4. The public demo: a private sandbox for every visitor

This is the one idea the rest of the design leans on. It is recommended, and it is the owner's to confirm (decision N1), because it sets what the public can do on a site that carries his name.

**The problem.** The coordinator's call is seeded demo accounts for all three roles, so a visitor can use the site at once. If those accounts were shared, every visitor would write into one database: a stranger could put an offensive product title or photo on the home page that the next recruiter sees.

**The design.** The seeded market is a **template**. A visitor who only looks sees the template, read-only and served from cache. The moment a visitor does something that needs an identity (picks a role, adds to the cart, registers), the server creates a **sandbox**: a private copy of the template's rows under a new id, with its own demo buyer, seller and admin. From then on the visitor sees and changes only that sandbox.

- **Switching roles** is one click in a bar at the top ("Người mua · Người bán · Quản trị"), so a visitor can post a product as the seller, approve it as the admin and buy it as the buyer.
- **Starting over** is one click: the sandbox is deleted and the visitor is back on the template.
- **Expiry.** A sandbox lives 24 hours. An expired sandbox is unreachable at once (every lookup checks the expiry) and its rows are removed by the next clean-up.
- **Reset of demo data** therefore needs no global job: each visitor resets their own, and the template is rebuilt from the repository on every deploy.
- **Bounds.** At most 5 new sandboxes an hour per address, 120 an hour in total, and 400 alive at once (the last figure is fixed in plan PR 10 from the measured size of one sandbox). Past a bound the visitor keeps browsing the template and is told the demo is full for now.

**What makes isolation hold.** Every table carries `sandbox_id`, every primary key is `(sandbox_id, id)`, and every foreign key includes `sandbox_id`, so the database itself refuses a row that points into another sandbox. Copying the template is then a plain `INSERT … SELECT` per table with the ids unchanged, and deleting a sandbox is one `DELETE` that cascades. On top of that, every query goes through a data layer that takes the caller's sandbox from the session and never from the request, and a test tries every read and every write from a second sandbox and expects nothing back (section 9).

**What it costs.** One extra column on every table and one extra argument on every query. That is the price of never having to moderate strangers.

**If the owner prefers a shared world** (N1, option B): `sandbox_id` and the copy step go away, plan PR 10 becomes a timed reset of the whole database, and this document's section 7.4 changes from "strangers see only their own writes" to a list of filters and limits. The plan marks the PRs that would change.

## 5. Data model

Postgres 18 on Neon. Amounts are whole đồng in `integer` columns; there is no decimal money anywhere. Times are `timestamptz`. Ids are UUIDs. Every table below except `sandboxes` and `rate_limits` has `sandbox_id` first in its primary key and in each foreign key; that is left out of the list to keep it readable.

### 5.1 Tables

| Table | Holds | Notable columns and rules |
|---|---|---|
| `sandboxes` | One row per visitor world, plus the template | `is_template`, `created_at`, `expires_at`, `ip_hash`; exactly one template row |
| `users` | Accounts | `email` (unique per sandbox, case-insensitive), `password_hash` (null for one-click demo accounts), `display_name`, `role`, `status` active or suspended, `is_demo`, `wallet_vnd` ≥ 0 |
| `sessions` | Signed-in browsers | `token_hash` (primary key), `user_id`, `expires_at` |
| `addresses` | One saved address per user | `recipient`, `phone`, `line`, `province` |
| `shops` | One per seller | `owner_id` unique, `name`, `slug`, `description`, `province`, `status` pending, active, rejected or suspended |
| `categories` | Catalogue tree, one level | `slug`, `name_vi`, `name_en`, `position` |
| `products` | What is for sale | `shop_id`, `category_id`, `slug`, `title`, `description`, optional `title_en` and `description_en` (seed only), `title_folded` (section 6.6), `price_vnd` > 0, `deal_price_vnd` null or below the price, `stock` ≥ 0, `status`, `rejection_reason`, `rating_sum`, `rating_count`, `sold_count` |
| `product_images` | Up to 4 per product | `position`, `kind` library or upload, `path`, `width`, `height`, `alt` |
| `uploads` | Files a seller uploaded | `owner_id`, `pathname`, `bytes`, `width`, `height` |
| `cart_items` | The cart | key `(user_id, product_id)`, `quantity` 1 to 10 |
| `checkouts` | One press of "Đặt hàng" | `buyer_id`, `idempotency_key` unique per buyer, `payment_method`, `voucher_id`, totals |
| `orders` | One per shop in a checkout | `status`, `payment_status`, `subtotal_vnd`, `discount_vnd`, `shipping_vnd`, `total_vnd`, the address as it was, `cancel_reason` |
| `order_items` | Lines | `title` and `unit_price_vnd` as they were, `quantity`, `line_total_vnd` |
| `order_events` | The timeline | `from_status`, `to_status`, `actor_id`, `actor_role`, `note`, `at` |
| `wallet_entries` | Demo wallet ledger | signed `amount_vnd`, `reason` seed, payment or refund, the checkout or order it belongs to |
| `vouchers` | Codes | `code` unique per sandbox, `kind`, `value`, `max_discount_vnd`, `min_spend_vnd`, `starts_at`, `ends_at`, `usage_limit`, `used_count`, `active` |
| `voucher_redemptions` | Who used what | unique `(voucher_id, user_id)` |
| `reviews` | Ratings | `order_item_id` unique, `product_id`, `author_id`, `rating` 1 to 5, `body`, `status` visible or hidden |
| `audit_log` | Admin actions | `actor_id`, `action`, `target_type`, `target_id`, `detail` |
| `rate_limits` | Counters | `key`, `window_start`, `count`; not per sandbox |

### 5.2 Rules the database enforces

`CHECK` constraints carry the rules that must hold whatever the code does:

- `orders.total_vnd = subtotal_vnd - discount_vnd + shipping_vnd`, and each part ≥ 0.
- `order_items.line_total_vnd = unit_price_vnd * quantity`.
- `products.stock >= 0`, `users.wallet_vnd >= 0`, `vouchers.used_count <= usage_limit`.
- `products.deal_price_vnd < price_vnd` when set.
- Deleting a category, shop or product that orders or products still point at is refused (`ON DELETE RESTRICT`); deleting a sandbox removes everything in it (`ON DELETE CASCADE`).

### 5.3 Rules in pure code

`src/domain` holds functions with no database and no framework, so they can be tested exhaustively and replayed from the golden dataset:

- **Pricing.** A shop's order: `subtotal` is the sum of unit price times quantity, using the deal price when there is one. `shipping` is 15.000 ₫, or 0 when that shop's subtotal reaches 99.000 ₫. `total = subtotal - discount + shipping`.
- **Voucher.** One code per checkout. It is valid when it is active, inside its dates, under its limits, unused by this buyer, and the checkout's item subtotal reaches the minimum spend. A percentage voucher is capped by `max_discount_vnd`; no voucher discounts more than the subtotal.
- **Allocation.** A checkout's discount is split across its shop orders in proportion to their subtotals, by largest remainder, so the parts are whole đồng, never negative, and sum exactly to the discount. Each order can then be cancelled and refunded on its own.
- **Order states.** `pending → confirmed → shipping → delivered`, and `cancelled` from `pending` or `confirmed` by the buyer or the seller, or from any state before `delivered` by an admin. One function, `canTransition(from, to, actorRole)`, is the only authority, and its full table is tested.
- **Payment.** Wallet: paid at checkout, refunded on cancellation. Cash on delivery: unpaid until `delivered`.
- **Product and shop states.** Product: `draft → pending → active` or `rejected`; `active ↔ hidden` by the seller; an edit to title, description or photos sends an active product back to `pending`. Shop: `pending → active` or `rejected`; `active ↔ suspended` by an admin.

### 5.4 The checkout transaction

Checkout is the one place where several rules meet, so it is one database transaction in one function:

1. Read the cart and lock the product rows in id order (`SELECT … FOR UPDATE`), which makes two buyers of the last unit queue up instead of both succeeding.
2. Re-check status, stock and prices from the locked rows; price the orders and allocate the voucher with the pure functions.
3. Insert the checkout, its orders, items and first events; reduce stock; record the voucher redemption and raise `used_count`; debit the wallet and write its ledger entry; empty the cart.
4. An `idempotency_key` sent by the form makes a double press return the first result instead of ordering twice.

A test runs two checkouts for the last unit at once and expects exactly one order and stock 0.

### 5.5 The template and copying it

The template is data in the repository (`seed/`): 8 categories, 6 shops, 48 products with their photos, 5 vouchers, a handful of delivered orders and reviews so no screen starts empty, and the three demo accounts. `npm run db:seed` writes it idempotently under a fixed sandbox id. Creating a sandbox copies those rows table by table in one transaction and shifts the seeded timestamps so the history always looks recent. "Chợ chớp" deals are products with a deal price; the strip counts down to midnight Vietnam time and starts again the next day, so nothing in the seed goes stale.

## 6. Architecture

One Next.js application and one Postgres database. No separate API server, no queue, no cache server.

### 6.1 Stack

| Piece | Choice | Why |
|---|---|---|
| Framework | [Next.js 16](https://nextjs.org/docs) (App Router), React 19, TypeScript in strict mode | The owner's decision. Version 16 needs Node 20.9 or newer, uses Turbopack by default and renames `middleware` to `proxy` ([upgrade guide](https://nextjs.org/docs/app/guides/upgrading/version-16)) |
| Runtime | Node 26 | Vercel's default for new projects ([Node versions](https://vercel.com/docs/functions/runtimes/node-js/node-js-versions)) and what this build host runs |
| Database | Postgres 18 on [Neon](https://neon.com/docs/introduction/plans) | The owner's decision. 18 is Neon's default for new projects ([version policy](https://neon.com/docs/postgresql/postgres-version-policy)) |
| Database access | [Drizzle ORM](https://orm.drizzle.team/) with `pg` | The schema is TypeScript with composite keys and `CHECK` constraints written where they are read; queries stay close to SQL; migrations are plain SQL files a reviewer can read |
| Connection | `pg` pool over Neon's pooled connection string, with `attachDatabasePool` from `@vercel/functions` | Neon's own recommendation for Vercel's Fluid compute ([connection methods](https://neon.com/docs/guides/vercel-connection-methods)); checkout needs interactive transactions, which the HTTP driver does not give |
| Validation | Zod | One schema per form, used by the server action and the form's error display |
| Styling | Tailwind CSS 4, tokens in CSS (`@theme`), no component library | Look A is small and specific; a library would have to be fought into it |
| Sessions and passwords | Written in the repository, about 150 lines, on Node's `crypto` (section 6.4) | Accounts are scoped to a sandbox and switch role in one click, which auth libraries do not model; there is no OAuth, email or token flow to get wrong. Decision N4 offers a library instead |
| Images | Static files for the catalogue; `sharp` and a private Vercel Blob store for uploads (section 6.5) | Stays out of the image optimiser's 5,000 transformations a month |
| Tests | Vitest, Testing Library, Playwright with axe | Section 9 |

Drizzle is at 0.45 with a 1.0 beta in progress; the project pins 0.45 and treats 1.0 as an ordinary dependency update later.

### 6.2 Layout

```
src/
  app/                  routes only: pages, layouts, route handlers
    [locale]/           buyer pages
    [locale]/seller/    seller area
    [locale]/admin/     admin area
    api/                upload, media, cron clean-up, readiness
  features/<name>/      a feature's components and its server actions
  server/               server-only code
    db/                 schema, client, migrations
    auth/               sessions, passwords, the actor
    data/               the data layer: every query and every mutation
    media/              the image store (disk in development, Blob in production)
  domain/               pure rules: money, vouchers, order states, text folding
  ui/                   the design system components
  i18n/                 vi.json, en.json
seed/                   the template: data and the photo manifest
public/catalog/         catalogue photos, already sized
evals/                  the golden dataset
e2e/                    Playwright
scripts/                guards, quality tooling, image tooling
docs/                   every document
```

Two import rules, enforced by lint: only `src/server/data` may import the database client, and `src/domain` imports nothing from Next.js, the database or `src/server`.

### 6.3 What renders where

- **Server Components by default.** Pages fetch through the data layer and send HTML. No page waits on a client fetch for its first content.
- **Client Components only where there is interaction:** the cart quantity stepper, the photo gallery, the deal countdown, the filter sheet on a phone, forms that show pending and error states, the upload control.
- **Mutations are Server Actions.** An action is three lines: parse the input with Zod, call one data-layer function, revalidate. Next.js treats every action as a public POST endpoint and says so ([data security](https://nextjs.org/docs/app/guides/data-security)); so authentication, authorisation and validation live in the data-layer function, never in the page that renders the form.
- **Route handlers** only where a form post does not fit: image upload, private image delivery, the daily clean-up, a readiness probe.
- **`proxy.ts`** does one thing: send `/` to the visitor's language. It makes no access decision; the Next.js docs warn that a matcher change can silently drop proxy coverage ([proxy](https://nextjs.org/docs/app/api-reference/file-conventions/proxy)).

**Caching.** With [Cache Components](https://nextjs.org/docs/app/getting-started/caching) on, a catalogue query is one function that takes a sandbox id. Called with the template's id it is cached (`'use cache'` with a lifetime in hours) and shared by every anonymous visitor, so those pages cost no database time. Called with a visitor's own sandbox id it is not cached. The header, footer and page frame are static; the parts that depend on the session stream in. A deploy rebuilds the template and its cache together.

### 6.4 Authentication and role checks

**Sessions.** Signing in (one-click demo role, or email and password) creates a random 256-bit token. The browser holds it in a cookie named `__Host-cm_session` (`HttpOnly`, `Secure`, `SameSite=Lax`, path `/`); the database holds only its SHA-256. A session ends with its sandbox, on sign-out, on role switch (a new token is issued) and when an admin suspends the user.

**Passwords.** `scrypt` from Node's `crypto` at one of the settings OWASP lists (N=2^16, r=8, p=2), with a random salt and the parameters stored beside the hash so they can be raised later ([OWASP password storage](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html)). Sign-in answers the same way and takes the same time whether the email exists or not.

**The actor.** One function, `getActor()`, reads the cookie and returns `{ sandboxId, userId, role, shopId }` or nothing. Every data-layer function takes the actor as its first argument and does three things before touching a row:

1. **Scope**: every statement filters by `actor.sandboxId`.
2. **Role**: the function names the roles that may call it.
3. **Ownership**: a seller acts only on their shop's rows, a buyer only on their own cart, orders and reviews.

A function that forgets any of the three is caught by the authorisation matrix (section 9.2), which fails on a mutation it has no rows for.

### 6.5 Images within the free tiers

**Catalogue photos** are files in the repository, cut to 400 and 800 px squares in WebP, and served as static assets with `srcset`. `next/image` runs with `unoptimized` set for the whole project, so the optimiser, which the Hobby plan caps at [5,000 transformations a month](https://vercel.com/docs/image-optimization/limits-and-pricing), is never used.

**Uploads** (if decision N3 allows them on the public site):

1. The browser shrinks a large photo before sending, because a Vercel function accepts at most [4.5 MB](https://vercel.com/docs/functions/limitations) in a request.
2. `POST /api/upload` checks the session, the seller role, the rate limit and the sandbox's quota (6 files), then reads the first bytes to confirm JPEG, PNG or WebP whatever the file name or content type claim.
3. `sharp` decodes it with a pixel limit, rotates it upright, drops all metadata and re-encodes it as one WebP at most 1200 px wide. The bytes a stranger sent are never stored or served; only the re-encoded picture is.
4. The file goes into a **private** [Vercel Blob](https://vercel.com/docs/vercel-blob/private-storage) store under the sandbox's id. It has no public URL. `GET /api/media/<id>` serves it only to a session of the same sandbox.
5. Clean-up deletes a sandbox's files by the names recorded in `uploads`; deleting is free and needs no listing.

In development and CI the same interface writes to a local folder, so no agent ever needs a storage token. If N3 is "no uploads", the upload route is switched off on the public site by an environment flag, sellers choose from the library, and no Blob store is created.

### 6.6 Search

Titles are folded in code before they are stored (`title_folded`): lower case, combining marks removed, `đ` to `d`. The query is folded the same way, so "ca phe den" meets "Cà phê đen" without depending on a database dictionary. Matching uses `pg_trgm` word similarity for small typos, ordered by similarity and then by units sold ([Neon supports pg_trgm](https://neon.com/docs/extensions/pg-extensions)). With about 50 products in a sandbox this is a filtered scan and that is said honestly; at real size it would be a trigram index. The golden search cases (section 9.3) pin the behaviour.

### 6.7 Languages

Proposed (decision N5): Vietnamese first with an English switch. Routes carry the language (`/vi/…`, `/en/…`) so pages stay cacheable and links are shareable. Strings live in two dictionaries, following the pattern in the [Next.js guide](https://nextjs.org/docs/app/guides/internationalization) with no extra library, and a test fails when a key exists in one and not the other. Seeded categories and products carry both languages; what a visitor types is shown as typed. Errors are stable codes that the interface translates.

## 7. Security at the trust boundaries

### 7.1 The boundaries

| Boundary | Threat | Control | Proof |
|---|---|---|---|
| Browser to server action or route | Forged or replayed request, cross-site request | Actions are POST only and Next.js compares `Origin` with `Host`; the session cookie is `SameSite=Lax` and `__Host-`; an idempotency key on checkout | End-to-end test posts from another origin and is refused |
| Any input | Wrong type, huge value, hostile text | A Zod schema on every action and route; length caps on every text field; React escapes output; user text is plain text, never HTML or Markdown, and never becomes a link | Unit tests per schema; a guard fails on `dangerouslySetInnerHTML` |
| Session to data | Acting without signing in, as another role, on someone else's rows | The actor's scope, role and ownership checks in every data-layer function (section 6.4) | The authorisation matrix (section 9.2) |
| Sandbox to sandbox | Reading or changing another visitor's data | Composite keys in the database; scope from the session only; expiry checked on every lookup | The isolation test and its planted defects |
| Upload | A file that is not an image, a decompression bomb, hidden metadata, a hostile file served back | Type by content, size and pixel limits, re-encoding, private storage, per-sandbox and daily quotas (section 6.5) | A set of hostile files in the golden dataset, each of which must be refused |
| Sign-in | Guessing passwords, learning which emails exist | scrypt, constant response, 10 attempts per 15 minutes per address and email | Integration tests |
| Anyone to the free tier | Burning the month's allowance | Section 7.3 and section 10 | Limiter tests; the caps are constants in one file |
| Scheduler to clean-up route | Anyone calling it | Vercel sends `Authorization: Bearer $CRON_SECRET`; the route compares it and refuses otherwise ([cron jobs](https://vercel.com/docs/cron-jobs/manage-cron-jobs)) | Integration test with and without the header |
| Repository to production | A bad migration, a leaked secret | Migrations are reviewed SQL, tested from empty and from `main`; a guard flags any `DROP`, `TRUNCATE` or bulk `DELETE` for the owner; secret scanning on every pull request; secrets exist only in Vercel | Section 9.4 |

### 7.2 Headers

Set once for every response: a Content Security Policy that allows only the site's own origin (fonts, scripts and images are all self-hosted, so no third-party origin is listed), `frame-ancestors 'none'`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, and HSTS. A nonce-based script policy would force every page to render per request, which works against the free-tier budget; v1 therefore allows inline scripts and records that as a known gap.

### 7.3 Rate limits

A fixed-window counter in Postgres (`rate_limits`), incremented with one `INSERT … ON CONFLICT … RETURNING`. No extra service. Addresses are stored only as a keyed hash.

| Action | Limit |
|---|---|
| Create a sandbox | 5 an hour per address, 120 an hour overall, 400 alive |
| Sign in | 10 per 15 minutes per address and email |
| Register | 5 an hour per sandbox |
| Search | 60 a minute per address |
| Checkout | 20 an hour per sandbox |
| Review | 20 an hour per sandbox |
| Upload | 6 per sandbox, 50 a day overall |

The Hobby plan also includes one Vercel WAF rate-limit rule ([rate limiting](https://vercel.com/docs/vercel-firewall/vercel-waf/rate-limiting)); the owner can point it at sandbox creation as an outer layer. It is optional and is one of his clicks in the runbook.

### 7.4 What the public demo lets a stranger do

| A stranger can | A stranger cannot |
|---|---|
| Browse the template market, read-only | Change the template: only a merged pull request does that |
| Create a private sandbox, within the limits | See, change or learn of anything in another visitor's sandbox |
| Act as buyer, seller and admin inside it | Reach any admin function that affects the public site; none exists |
| Register accounts that live and die with the sandbox | Create an account that outlives 24 hours, or cause any email to be sent |
| Type product, shop and review text that only they see | Publish text or pictures that another visitor sees |
| Upload up to 6 photos that only they see (decision N3) | Get a public link to an uploaded file |

## 8. Design system

The source is look A, "Mây Tre": `design/looks/a/index.html`, `design/looks/a/style.css` and the screenshots in `design/looks/shots/`. Those files are the reference; nothing is moved out of them. The application rebuilds the look as tokens and components.

### 8.1 Principles

1. **Paper, not chrome.** Warm paper background, hairlines instead of boxes and shadows. A card is a photo with text set on the page.
2. **Photographs and names lead.** Serif product names, tall photos, generous gutters. Two columns on a phone, four on a desktop.
3. **Pine for action, ochre for attention, never both on one control.** Ochre marks deals and counts; it is never body text.
4. **Phone first.** Every screen is designed and captured at 390 × 844 before 1440 × 900.
5. **Quiet states.** Loading, empty and error states use the same paper and type, with one line of plain Vietnamese.

### 8.2 Colour tokens

| Token | Value | Use |
|---|---|---|
| `paper` | `#f8f2e6` | Page background |
| `card` | `#fffcf5` | Raised surfaces, inputs, the footer |
| `wash` | `#efe6d3` | Table header, selected row, skeleton |
| `ink` | `#2b2118` | Text |
| `muted` | `#65574a` | Secondary text, placeholders |
| `line` | `#d9cbb3` | Hairlines, image borders |
| `pine` | `#1e4a3b` | Primary actions, links, the wordmark, the deal band |
| `on-pine` | `#f8f2e6` | Text on pine |
| `ochre` | `#e2b13c` | Deal badge, cart count, focus ring on pine |
| `brick` | `#9b2c1f` | Errors and destructive actions (new; look A had none) |

Measured contrast: ink on paper 14.1, muted on paper 6.3, muted on card 6.8, muted on wash 5.6, pine on paper 9.0, on-pine on pine 9.0, ink on ochre 7.9, brick on paper 6.8, card on brick 7.4. Every text pair is at or above 4.5:1, and a test reads the token file and fails if one drops below.

### 8.3 Type

- **Fraunces** for headings, product names and the wordmark (italic 600 for "Chợ Mây").
- **Be Vietnam Pro** for everything else.
- Both include the Vietnamese subset and are loaded with `next/font`, which downloads them at build time and serves them from the site's own origin ([fonts](https://nextjs.org/docs/app/getting-started/fonts)); the browser never contacts a font service.
- Sizes: 12, 13, 15, 16 (body), 17, 20, 24, 30, 40 and 68 px. Line height 1.6 for body, 1.1 for display.

### 8.4 Space, shape, motion

A 4 px grid. Corners: 4 px on controls, 6 px on photos and cards, and the arch only on the hero photo. No shadows. Controls are 48 px tall. Motion is limited to colour and underline changes of 150 ms, and only under `prefers-reduced-motion: no-preference`.

### 8.5 Components

Built once in `src/ui`, each with its states (default, hover, focus, disabled, pending, error):

Button (primary, quiet, danger) · Field, Select, Checkbox, Radio · Quantity stepper · Price (deal and struck-through original) · Badge and order status badge · Product card · Deal card · Category chip with a round photo · Header (wordmark, search, account, cart) · Demo bar (role switch, time left, start over) · Footer · Breadcrumbs · Pagination · Tabs · List that is a table on a desktop and cards on a phone · Empty state · Inline alert · Confirm dialog · Skeleton · Order timeline · Rating stars · Photo gallery · Filter sheet · Checkout steps.

A page at `/styleguide` shows every component in every state; it is the subject of the design-system pull request's screenshots and a useful portfolio page in itself.

### 8.6 Accessibility

Contrast at least 4.5:1, tap targets at least 44 px, a visible 3 px focus ring, a label on every input, one `main` landmark, real headings in order, alt text on every photo (empty where the photo only repeats its label), keyboard access to everything, `lang` set per page. An axe scan runs in the end-to-end tests on every main screen at both sizes.

### 8.7 Imagery

- **Real photographs only**, from sources whose licence allows free reuse: CC0 and public domain first, CC BY with credit. No CC BY-SA, to keep reuse simple. No AI-generated pictures, no placeholder boxes.
- **Each photo is looked at** before it is used: no brand marks, no recognisable faces.
- **Processing:** a square crop around the subject, then 400 and 800 px WebP, each under 120 KB. The hero is 1280 px wide.
- **Credits:** `docs/credits.md` records file, subject, author, licence and source for every photo, the site has a credits page, and a guard fails when a file in `public/catalog/` has no row.
- **Count:** 19 photos exist in `design/looks/img` from the look study. The full seed needs 48 product photos, so about 30 more are sourced in plan PR 7.
- **From the first page.** The first pull request that shows a page already uses the hero photograph; no screen is ever built on grey boxes and restyled later.

## 9. Testing, CI and the quality harness

The owner's rule: quality is guaranteed by a golden dataset, guardrails, CI and QA, the log of every test run is kept, and every document lives in `docs/`.

### 9.1 Layers

| Layer | Tool | What it proves |
|---|---|---|
| Pure rules | Vitest | Pricing, voucher validity and allocation, every order-state pair for every role, text folding. Line coverage of `src/domain` at least 95 % |
| Data layer | Vitest on a real Postgres 18 | Each mutation's success and main failures, the constraints, the checkout race, sandbox copy and clean-up, limits |
| Authorisation matrix | Vitest, table-driven | Section 9.2 |
| Components | Vitest with Testing Library | Each `src/ui` component's states; token contrast; dictionary key parity |
| End to end | Playwright (Chromium) with axe, on a built app and a seeded database, at 390 × 844 and 1440 × 900 | The buyer, seller and admin journeys, role switching, isolation between two browsers, accessibility of each main screen |

### 9.2 The authorisation matrix

One table lists every mutation and every private read against seven callers: nobody, buyer A, buyer B, seller A, seller B, the admin, and an admin of another sandbox. Each cell says allowed or refused, and the test calls the real data-layer function for each cell. A mutation that exists in the code and not in the table fails the test, so a new feature cannot ship without stating who may use it.

### 9.3 The golden dataset (`evals/`)

Fixed inputs with known-right answers, replayed by CI on every pull request:

- **`evals/golden/pricing.json`**: at least 40 carts (one shop and several, deals, each voucher kind, the cap, the minimum spend, the free-shipping threshold, awkward remainders) with the expected subtotal, discount per order, shipping and total.
- **`evals/golden/search.json`**: queries with the products that must come first, including queries typed without diacritics and with a typo.
- **`evals/golden/uploads/`**: hostile files (wrong type behind a `.jpg` name, an oversized image, a decompression bomb, a file with location metadata) and the result each must get.
- **`evals/planted/`**: planted defects. Each is a small patch that breaks one rule (remove a role check, drop the sandbox filter from a query, skip the stock lock, let a voucher exceed its limit) with the name of the check that must then fail. CI applies each patch and fails if the suite still passes. Every break a reviewer makes by hand that the tests catch is added here, so it is replayed forever.

### 9.4 Guards

Small scripts in `scripts/guards/`, each with its own self-test, run in CI and by builders before they push:

| Guard | Fails when |
|---|---|
| `pr-title` | The title is not `type(scope): subject`, or a plan pull request's title is not the plan's |
| `plan-scope` | A plan pull request touches a path outside its section without naming it and its reason |
| `no-comments` | Code has a comment that is not one of the allowed kinds (section 9.5) |
| `secrets` | `gitleaks` finds a secret in the pull request's commits |
| `brand` | A real marketplace's name or brand colour appears in code, copy or styles |
| `credits` | A catalogue photo has no credit row, or a credit row has no file |
| `image-budget` | A catalogue photo is over its size limit, or the image optimiser is switched on |
| `deps` | A dependency is added that the pull request's plan section does not list |
| `migrations` | The schema and the migration files disagree, or a new migration drops or deletes data without the owner's recorded approval |
| `doc-links` | A relative link in `docs/` does not resolve |

An **agent guard** in `.claude/settings.json` (deny rules and a `PreToolUse` hook) refuses, whatever the prompt says: merging, pushing to `main`, force-pushing, deleting a branch, any deploy command, reading `.env` files other than `.env.example`, and changing repository settings.

### 9.5 The comment rule

Agent-written code carries no comments except: a licence header; a constraint forced by a dependency or platform, with its link; a lint suppression with its reason; a doc comment on a public API; an issue link. The `no-comments` guard enforces it, and the names of functions and tests carry the explanation instead.

### 9.6 CI

GitHub Actions, free on standard runners for public repositories ([billing](https://docs.github.com/en/billing/concepts/product-billing/github-actions)). Jobs: `lint`, `typecheck`, `unit`, `integration` (with a `postgres:18` service), `build`, `e2e`, `guards`, `planted-defects`, `audit` (`npm audit` at level high). All are required for merge. CI holds no production secret: it never talks to Neon or Vercel.

### 9.7 Review and what is kept

- **Three hands.** A builder writes the pull request; an independent reviewer repeats its checks in a fresh clone, tries to break it, and gives one verdict; the coordinator merges at the reviewed commit. Agents never merge.
- **Screenshots are part of the deliverable.** Every pull request that changes a screen delivers captures at 390 × 844 first and 1440 × 900 second, embedded in its description, of each screen it changes and each new state. The reviewer takes their own.
- **Every test run leaves a log that is kept.** A workflow copies each CI run's test reports and coverage summary to an orphan branch, `qa-logs`, which never expires; builders and reviewers save their live-run logs and screenshots there with one script. GitHub deletes run logs and artifacts after 90 days, which is why the branch exists.
- **One builder at a time** on the shared 2-core host, and builds and browsers start only when its 1-minute load is 4 or lower.
- **Agents ask first** before any install and before any GitHub write their task does not name. Approving the plan names, for each pull request, the dependencies it may install and the writes its builder and reviewer make (push the branch, open one draft pull request, save logs to `qa-logs`, post one review).

`docs/process/pipeline.md` and `docs/quality/README.md`, written in plan PR 2, hold the procedures.

## 10. Free-tier limits and how the app stays inside them

### 10.1 The limits (read 2026-12-17)

| Service | Limit | Source |
|---|---|---|
| Vercel Hobby | 100 GB data transfer, 1,000,000 function invocations, 4 hours of active CPU, 1,000,000 CDN requests a month | [Hobby plan](https://vercel.com/docs/plans/hobby) |
| | A function runs at most 300 s with 2 GB; a request body is at most 4.5 MB | [Function limits](https://vercel.com/docs/functions/limitations) |
| | 100 deployments a day; a build may take 45 minutes | [Limits](https://vercel.com/docs/limits) |
| | Scheduled jobs run at most once a day, within an hour of the set time | [Cron pricing](https://vercel.com/docs/cron-jobs/usage-and-pricing) |
| | 5,000 image transformations a month | [Image limits](https://vercel.com/docs/image-optimization/limits-and-pricing) |
| | Blob: 1 GB stored, 2,000 uploads or lists and 10,000 uncached reads a month, 10 GB transfer | [Blob pricing](https://vercel.com/docs/vercel-blob/usage-and-pricing) |
| | Runtime logs are kept 1 hour; 3 firewall rules, one of them a rate limit | [Hobby plan](https://vercel.com/docs/plans/hobby) |
| | Past a limit the feature stops, usually for 30 days; nothing is charged | [Hobby plan](https://vercel.com/docs/plans/hobby) |
| | Personal or non-commercial use only | [Terms, section 4](https://vercel.com/legal/terms) |
| Neon Free | 100 compute-unit hours a month per project (400 hours at the smallest size), scaling to zero after 5 idle minutes | [Neon plans](https://neon.com/docs/introduction/plans) |
| | 1 GB of storage per project, 5 GB of network transfer a month, 10 branches, 6 hours of restore history | [Neon plans](https://neon.com/docs/introduction/plans) |
| | Past the compute or transfer limit the database is suspended until the next month; data is not deleted | [Neon plans](https://neon.com/docs/introduction/plans) |
| GitHub | Actions are free on standard runners for a public repository | [Actions billing](https://docs.github.com/en/billing/concepts/product-billing/github-actions) |
| | Runs, logs and artifacts are deleted after 90 days by default | [Retention](https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/enabling-features-for-your-repository/managing-github-actions-settings-for-a-repository) |

### 10.2 How the app stays inside

| Risk | What keeps it inside |
|---|---|
| Database hours | Anonymous pages come from cache and never wake the database. It runs only while a visitor with a sandbox is active, then sleeps after 5 minutes. The owner caps the compute at its smallest size (one click, in the runbook). A crawler cannot create a sandbox: that takes a POST |
| Database storage | A sandbox is a few hundred small rows (measured in plan PR 10); 400 alive at once stays far under 1 GB; uploads are not in the database |
| Function CPU | The same cache; rate limits on every expensive action; scrypt is the costliest call and is limited per address |
| Image transformations | The optimiser is off; photos are pre-sized files |
| Blob | One file per upload, 6 per sandbox, 50 a day overall, which stays under 2,000 operations a month; deletes are free; if Blob is ever blocked, uploads switch off and the library remains |
| Data transfer | Photos under 120 KB with long cache headers |
| Deployments and builds | Only `main` deploys (decision N8), so a builder's pushes do not spend the 100 a day |
| Neon branches | No preview deployments, so no preview branches against the limit of 10 |

### 10.3 When a limit is reached anyway

Nothing is charged; a feature stops. The site is built so the stop is polite: the cached template keeps serving the catalogue with no database, and any action that needs the database shows one line, "Bản demo đang nghỉ, mời bạn quay lại sau", instead of an error page. The runbook tells the owner where to look once a month: Vercel → Usage, and Neon → the project's Monitoring page.

## 11. Deployment and who does what

- **Agents never deploy and never hold a secret.** They build and test against a local Postgres in Docker; CI uses its own.
- **The owner connects the services himself**, once, when plan PR 6 lands: he creates the Neon project, imports the repository into Vercel, links the two, and sets two random values. The plan gives the clicks in order.
- **The build does the rest.** On Vercel the build runs the migrations with the direct connection string, writes the template, and builds the site. A failed build leaves the previous deployment serving.
- **Migrations are forward-only and compatible with the previous deployment's code**, so a failed build after a migration harms nothing. One that drops or deletes data is a decision for the owner before merge.
- **Going live** on every merge to `main`, or only when the owner promotes a build, is decision N7. Preview deployments for branches are decision N8.
- **Production only.** No staging environment; the reviewer's fresh clone and CI are the rehearsal.
- **One region for both halves.** Vercel runs functions in Washington by default ([function regions](https://vercel.com/docs/functions/configuring-functions/region)) and a Neon project's region is fixed when it is created ([Neon regions](https://neon.com/docs/introduction/regions)). The database and the functions must sit together, and where is decision N12.

Two things about the hosting the owner chose that he should know, neither a reason to change it. Vercel's terms let it use Hobby-plan content for model training unless the account opts out in its settings; the repository is public in any case. And Vercel may remove a Hobby deployment at its discretion; the repository and the runbook are enough to bring the site up again elsewhere.

## 12. Versions and sources

Read from the npm registry and the vendors' documentation on 2026-12-17. Plan PR 1 pins what installs cleanly together and says so if it had to step back from one of these.

| Package | Version | | Package | Version |
|---|---|---|---|---|
| next | 16.5.3 | | zod | 4.6.7 |
| react, react-dom | 19.3.1 | | vitest | 5.1.2 |
| typescript | 7.0.2 | | @playwright/test | 1.65.1 |
| tailwindcss | 4.3.5 | | sharp | 0.35.6 |
| drizzle-orm | 0.45.4 | | @vercel/blob | 2.9.0 |
| drizzle-kit | 0.31.11 | | @vercel/functions | 4.0.3 |
| pg | 8.23.1 | | eslint | 10.17.0 |

Playwright is held at 1.65.1, one release behind the newest, because it matches the Chromium build already on the build host, so no browser has to be downloaded there.

Documentation used: Next.js [data security](https://nextjs.org/docs/app/guides/data-security), [authentication](https://nextjs.org/docs/app/guides/authentication), [proxy](https://nextjs.org/docs/app/api-reference/file-conventions/proxy), [caching](https://nextjs.org/docs/app/getting-started/caching), [internationalisation](https://nextjs.org/docs/app/guides/internationalization), [image component](https://nextjs.org/docs/app/api-reference/components/image) and the [version 16 upgrade guide](https://nextjs.org/docs/app/guides/upgrading/version-16); Vercel [Hobby plan](https://vercel.com/docs/plans/hobby), [limits](https://vercel.com/docs/limits), [function limits](https://vercel.com/docs/functions/limitations), [function regions](https://vercel.com/docs/functions/configuring-functions/region), [cron jobs](https://vercel.com/docs/cron-jobs/usage-and-pricing), [Blob pricing](https://vercel.com/docs/vercel-blob/usage-and-pricing) and [private storage](https://vercel.com/docs/vercel-blob/private-storage), [Git configuration](https://vercel.com/docs/project-configuration/git-configuration), [promoting a deployment](https://vercel.com/docs/deployments/promoting-a-deployment), [rate limiting](https://vercel.com/docs/vercel-firewall/vercel-waf/rate-limiting) and [terms](https://vercel.com/legal/terms); Neon [plans](https://neon.com/docs/introduction/plans), [connecting to Vercel](https://neon.com/docs/guides/vercel-overview), the [Neon-managed integration](https://neon.com/docs/guides/neon-managed-vercel-integration), [connection methods](https://neon.com/docs/guides/vercel-connection-methods), [extensions](https://neon.com/docs/extensions/pg-extensions) and [version policy](https://neon.com/docs/postgresql/postgres-version-policy); GitHub [Actions billing](https://docs.github.com/en/billing/concepts/product-billing/github-actions); OWASP [password storage](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html).

## 13. Not verified

Stated so the first builders check rather than trust:

- That Next.js 16.5 accepts TypeScript 7.0 and ESLint 10; only the version numbers were read.
- How Cache Components behave when one route serves the cached template to anonymous visitors and uncached data to sandbox visitors. Section 6.3 states the intent.
- The size of one sandbox in the database. The cap of 400 is an estimate until plan PR 10 measures it.
- That a private Blob store can be created on the Hobby plan. The pricing page says Blob is available on all plans and prices private and public stores alike.
- The labels of buttons in the Vercel and Neon dashboards. They are taken from the documentation, not from clicking.
- That the list of provinces in the address form is the current official one.
