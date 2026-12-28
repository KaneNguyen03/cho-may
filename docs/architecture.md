# Architecture, as built

What Chợ Mây is made of at the launch (plan PR 22), read from the code. The reasons are in [design.md](design.md); where the build left the design, the entry of [decisions.md](decisions.md) that says so is named.

## The picture

```mermaid
flowchart TB
  visitor([A visitor's browser])
  subgraph vercel [Vercel, Singapore]
    shell[Prerendered pages of the template<br/>home, category, shop, product, credits]
    pages[Server Components<br/>30 pages in vi and en]
    actions[Server Actions and the upload route<br/>every change a visitor makes is a POST]
    actor[getActor<br/>the only reader of the session cookie]
    data[Data layer, src/server/data<br/>schema, role, ownership, limit, sandbox]
    domain[Pure rules, src/domain<br/>prices, codes, order states, text]
    cron[Daily clean-up route<br/>behind CRON_SECRET]
  end
  db[(Postgres 18 on Neon<br/>21 tables, every visitor's row keyed by sandbox)]
  blob[(Private Blob store<br/>re-encoded photographs)]

  visitor -- GET, no cookie --> shell
  visitor -- GET with a session --> pages
  visitor -- POST --> actions
  pages --> actor
  actions --> actor
  actor --> data
  data --> domain
  data --> db
  actions -- an uploaded photograph --> blob
  cron --> data
  cron --> blob
  shell -. written at build time from .-> db
```

## One market for everybody, one copy for each visitor

- **The template** is one sandbox the build writes: 8 categories, 6 shops, 51 products of which 48 are on sale, 29 orders with their ratings, 5 codes. Every page a visitor without a session sees is prerendered from it and answers without the database (`templateCatalog` and its neighbours in `src/server/data/index.ts`, cached until the next deploy: decision C5).
- **A sandbox** is a copy of the template made in one transaction when a visitor first taps a role or adds to a cart (`createSandbox`, `src/server/data/sandbox.ts`). It lives 24 hours. Everything the visitor does is written there and read from there; nobody else's request can name it, because the sandbox comes only from the session.
- **A request with a session** gets the prerendered page first and, in the same response, the parts read from the visitor's own sandbox (`Visitors` in `src/features/catalog/Visitors.tsx`). Nothing of a sandbox is kept in a cache (decision B88).

## Layers, and the two rules lint holds

| Layer | Folder | What it may do |
|---|---|---|
| Pages | `src/app` | Read through the data layer, render. A page never asks the database. |
| Features | `src/features` | The views and the seven `actions.ts` files. An action reads the form, calls one data function with the actor, and refreshes. |
| Design system | `src/ui` | Components of look A, each with its states; no data. |
| Session | `src/server/auth` | The cookie, the token's seal, password hashing. `getActor()` is the only way to learn who acts. |
| Data layer | `src/server/data` | Every query. Each function takes the actor and checks the input's schema, the role, the ownership, the limit and the sandbox itself. |
| Pure rules | `src/domain` | Pricing, codes, order states, text folding, time. No import from Next.js, React, the database or `src/server`. |
| Media | `src/server/media` | Checks, re-encodes and stores an uploaded photograph; loads `sharp` and the Blob SDK only when one is needed (decision B100). |

Only `src/server/data` and `src/server/db` import the database client, and `src/domain` imports nothing from outside itself: both are lint errors otherwise (`eslint.config.mjs`).

## What renders where

- **Server Components** for every page. **Client Components** only where there is interaction: the demo bar, the cart stepper, the gallery, the countdown, the filter sheet, forms that show pending and error states, the upload control, dialogs.
- **Cache Components** is on (`next.config.ts`). The template's reads are `'use cache'`; a sandbox's reads are not.
- **Server Actions** for every change a visitor makes but one: a photograph is the body of a POST to `/api/upload`. The daily clean-up also changes rows, on a GET that only the scheduler's secret opens. The other routes are `/api/media/[id]` (a photograph, to a session of its sandbox), `/api/cron/cleanup`, `/api/ready` and `/healthz`.
- **`src/proxy.ts`** does one thing: it sends `/` to `/vi` or `/en` by the browser's language. It makes no access decision.

## The database

21 tables in 14 migrations (`src/server/db/migrations`), written with Drizzle and read with `pg`. Every table of a visitor's rows carries `sandbox_id` in its primary key and in its foreign keys, so a row cannot point across sandboxes. The database itself also holds: a wallet is the sum of its ledger entries, an order the sum of its lines, a checkout the sum of its orders; ledger entries and audit lines are only ever added; stock stays within 0 and 9.999; a sandbox holds six photographs (decisions B70, B87, B92, B115).

A checkout is one transaction: it locks the sandbox, the buyer, the products by id and the code in a fixed order, works out every price in `src/domain`, and writes the orders, the stock, the wallet and the code together or not at all (decisions B45, B66).

## Search engines and the address

The site's public address is one constant, `siteAddress` in `src/site.ts`. Page metadata, `robots.txt` and the sitemap read it and nothing else does, so the site works under any name that serves it. The public pages of the template name their canonical address and their other language; a page of one visitor says `noindex`. The details and their tests are in [security.md](security.md#search-engines-from-the-launch-on).

## Build, deploy, clean-up

- **Build** (`scripts/build/production.mjs`, on Vercel): stop if `DATABASE_URL` is missing, apply the migrations, write the template, then `next build`, which prerenders the template's pages.
- **Deploy**: only `main` deploys (`vercel.json`); a merge by the coordinator puts a change live. Agents never deploy.
- **Clean-up**: once a day the scheduler calls `/api/cron/cleanup` with `CRON_SECRET`; it removes ended sandboxes, old counters and the files of removed photographs. Making a sandbox also removes the ended ones first, so the table never holds more than the 400 that may be alive (decision B139).

## Where the build left the design

| Design | As built | Decision |
|---|---|---|
| TypeScript 7 | TypeScript 6.0.3, until the lint configuration takes 7 | B1 |
| The template cached for hours | Cached until the next deploy | C5 |
| Search by `pg_trgm` in the database | The same rule in code for the template, so a search costs the database nothing; `pg_trgm` for a sandbox | B5 |
| Checkout 20 an hour and no bound for a sandbox's life | 20 an hour, and 12 in a sandbox's life | B139 |
| A sandbox's catalogue cached | Read for each request; no cache holds a visitor's rows | B88 |
| `robots.ts` from the first deploy | A `noindex` header until the launch, then `robots.ts` and the sitemap | N10 |
