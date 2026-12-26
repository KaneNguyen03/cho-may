# Decisions

The short record of what is settled for Chợ Mây and who settled it, and the list of choices only the owner can make. Reasons live in [design.md](design.md); the order of work lives in [plan.md](plan.md). An entry is never edited after it is recorded: a later entry replaces it and names the one it replaces.

## Decided by the owner

Recorded on 2026-12-17. Not reopened by the design or the plan.

| # | Decision | Where it shows |
|---|---|---|
| D1 | Chợ Mây is a portfolio piece. Recruiters and engineers will open it. | design §1, §2 |
| D2 | The first version has all three roles: buyer, seller and admin. | design §3 |
| D3 | The name is Chợ Mây; the repository is `KaneNguyen03/cho-may` and is public. | — |
| D4 | Next.js and Postgres, on Neon's free tier and Vercel's free tier. | design §6, §10 |
| D5 | The look is A, "Mây Tre", from `design/looks/a`. | design §8 |

## The coordinator's calls

Told to the owner and not objected to. They are the coordinator's, not the owner's, and he can overturn any of them.

| # | Call | Where it shows |
|---|---|---|
| C1 | Payment is simulated: cash on delivery and a demo wallet. No payment provider, nothing that costs money. | design §3.1, §5.3 |
| C2 | Seeded demo accounts for all three roles and a seeded catalogue, so a visitor can use the site at once. | design §4, §5.5 |
| C3 | At most one builder at a time on the shared 2-core host. | plan, first page |

## The owner's standing rules

They apply to every pull request, and this is where each is built in.

| # | Rule | Built in at |
|---|---|---|
| R1 | No comments in agent-written code, except a licence header, a constraint forced by a dependency or platform with its link, a justified lint suppression, a public API doc comment, or an issue link. | design §9.5; the `no-comments` guard, plan PR 2 |
| R2 | Quality is guaranteed by a golden dataset, guardrails, CI and QA. The log of every test run is kept. Every document lives in `docs/`. | design §9; plan PR 2 and each PR's checks |
| R3 | A visual design track with real, freely licensed imagery from the first pull request, and screenshots, phone first, with every pull request that changes a screen. | design §8.7; plan rules ("Screens"), from PR 1 |
| R4 | Agents ask before any install and before any GitHub write their task does not name. Agents never deploy and never read secrets. The owner connects Vercel and Neon himself. | plan rules ("Installs", "GitHub writes"); the agent guard; the owner's steps at PR 6 |
| R5 | Nothing paid. Anything that publishes under his name, sets what the public can do on the site, deletes something or cannot be undone is his decision, never assumed. | "Needs the owner" below; design §10; the `migrations` guard |
| R6 | An original shop: no name, logo, colour, layout, photo or copy of Shopee or any other real marketplace. | design §2; the `brand` guard |
| R7 | Small pull requests, each with a visible result, its tests and its dependencies; a builder, then an independent reviewer, then merge by the coordinator. | plan rules; every plan entry |

## Proposed by the design

The worker's proposals. Approving the design approves them; any can be struck without touching the owner's decisions.

- A private sandbox for every visitor (also N1 below, because it sets what the public can do).
- Drizzle with `pg` for database access, Postgres 18, Tailwind 4 with no component library.
- Sessions and password hashing written in the repository (also N4).
- One flat shipping rule, one voucher per checkout, no product variants, no chat, no email (design §3.4).
- Catalogue photographs served as ready-sized files, with Vercel's image optimiser switched off.
- Production only: no staging site and, unless N8 says otherwise, no preview deployments.

## Needs the owner

Twelve choices only he can make. Each has the options, the recommendation, and the last moment it can wait until. A one-line answer per item is enough, for example "N1 A".

**N1. What may a stranger do on the public site?** Needed before plan PR 3.
- A. *Recommended.* Each visitor gets a private sandbox: everything works, nothing they write is ever shown to anyone else, and it is deleted after 24 hours.
- B. One shared market with fixed demo accounts, wiped on a timer. Simpler to build, but a stranger's product title or photo is on the home page until the next wipe.
- C. Read-only: no demo roles at all, and a short video instead.

**N2. May strangers register accounts?** Needed before plan PR 11.
- A. *Recommended.* Yes, inside their own sandbox: the account and everything typed are deleted within 24 hours, and no email is sent or checked.
- B. No: the three demo accounts only.
- C. Real, lasting accounts. This needs an email service, a privacy notice and someone to moderate; not recommended for the first version.

**N3. May strangers upload photos?** Needed before plan PR 18.
- A. *Recommended.* Yes: only they can see the photo, it is re-encoded on arrival, 6 per sandbox and 50 a day overall, deleted with the sandbox. Needs one free private Blob store, which he creates.
- B. No: sellers choose from the licensed library; the upload code is built and tested but switched off on the public site. This is the zero-risk choice.

**N4. How does a visitor sign in?** Needed before plan PR 11.
- A. *Recommended.* One-click demo roles, plus email and password inside the sandbox, with the session code written in the repository on Node's built-in cryptography and tested like every other rule.
- B. The same, on an authentication library. Less code of ours, but its account tables do not fit accounts that belong to a sandbox without workarounds.
- C. Add "Sign in with GitHub or Google". He would create an OAuth app under his own account, and it only makes sense with lasting accounts (N2 C).

**N5. Which language is the interface in?** Needed before plan PR 5.
- A. *Recommended.* Vietnamese first, with an English switch, so a recruiter abroad can use it. Costs a second dictionary and English names in the seed.
- B. Vietnamese only, as look A is drawn.
- C. English only.

**N6. Which licence does the code carry?** Needed before plan PR 1.
- A. *Recommended.* MIT. Photographs keep their own licences, listed in the credits.
- B. Apache-2.0: the same freedom with a patent grant and a longer text.
- C. None: people may read the code but not reuse it.

**N7. How does a change go live?** Needed before plan PR 6.
- A. *Recommended.* Automatically when the coordinator merges into `main`. Every merged change has passed CI and an independent review, and agents still never deploy.
- B. By hand: a merge builds, and he presses Promote. One more step per change; nothing goes public without him.

**N8. Do branches get preview deployments?** Needed before plan PR 6.
- A. *Recommended.* No: only `main` deploys. Unreviewed work is never on a public address, and builders' pushes do not use up the free plan's 100 deployments a day or its 10 database branches.
- B. Yes, behind Vercel's sign-in wall, so he can open any branch on his phone before it merges.

**N9. What is the site's address?** Needed before plan PR 22; the first deploy uses the free one either way.
- A. *Recommended.* The free `vercel.app` address from the first deploy, and a subdomain of his own domain added at launch (one DNS record, free).
- B. The `vercel.app` address only.

**N10. May search engines list the site?** Needed before plan PR 22.
- A. *Recommended.* Hidden until launch, then listed.
- B. Always hidden: reachable only by its link.

**N11. Does the site carry his name?** Needed before plan PR 22.
- A. *Recommended.* A footer line "Built by" with his name, linking to the repository and to his own site; the README names him.
- B. No name on the site; only the repository shows whose it is.

**N12. Where do the database and the functions run?** Needed before plan PR 6. This cannot be changed once the database exists.
- A. *Recommended.* Singapore for both (Vercel `sin1`, Neon `aws-ap-southeast-1`): fastest for visitors in Vietnam, where the shop is set. Cached pages are fast everywhere regardless.
- B. Washington and Northern Virginia, both services' defaults: fastest for visitors in the United States.

## Worth knowing, not a choice

- Vercel's terms limit the free plan to personal or non-commercial use. A portfolio demo with simulated money fits that as the worker reads it; it is not legal advice.
- The same terms let Vercel use free-plan content for model training unless the account opts out in its settings. The repository is public in any case.
- Pull request #1 (the three looks) is still a draft. The plan needs it merged before plan PR 1, because the design refers to `design/looks/a` and PR 1 copies the hero photograph from it.

## Answered by the owner on 2026-12-18

Recorded by the builder of plan PR 1 from the coordinator's task, which passed the owner's answers on. The owner approved the design and the plan, and answered every item of "Needs the owner" above with option A, the recommended one.

| # | Answer | What it settles |
|---|---|---|
| Plan | Approved | [plan.md](plan.md) and [design.md](design.md) as merged in pull request #2 |
| N1 | A | A private sandbox for each visitor, deleted after 24 hours |
| N2 | A | Strangers may register inside their own sandbox; no email is sent or checked |
| N3 | A | Strangers may upload photos only they can see, within the quotas; the owner creates one private Blob store |
| N4 | A | One-click demo roles, plus email and password, on session code written in the repository |
| N5 | A | Vietnamese first, with an English switch |
| N6 | A | MIT. Photographs keep their own licences, listed in [credits.md](credits.md) |
| N7 | A | A change goes live when the coordinator merges into `main` |
| N8 | A | No preview deployments: only `main` deploys |
| N9 | A | The free `vercel.app` address first, and a subdomain of his own domain at launch |
| N10 | A | Hidden from search engines until launch, then listed |
| N11 | A | A "Built by" footer line with his name, and the README names him |
| N12 | A | Singapore for both: Vercel `sin1` and Neon `aws-ap-southeast-1` |

The owner's go before plan PR 10 merges, his steps at PR 6 and PR 18, and "launch" at PR 22 are separate from these answers and are still his to give.

## Recorded by the builder of plan PR 1 on 2026-12-18

A builder's call, made under the plan's instruction to step back one major version where the named versions do not work together. The owner or the coordinator can overturn it.

| # | Call | Why |
|---|---|---|
| B1 | TypeScript is pinned at 6.0.3, not the 7.0.2 of design §12. This replaces that row of the design's version table until `typescript-eslint` accepts TypeScript 7. Every other package the design gives a version for is pinned at that version. | Next.js 16.5.3 itself builds with TypeScript 7 ([TypeScript](https://nextjs.org/docs/app/api-reference/config/typescript)). Its lint configuration does not: `eslint-config-next` 16.5.3 asks for TypeScript below 6.1.0, npm refuses to install the two together, and the [ESLint page](https://nextjs.org/docs/app/api-reference/config/eslint) says ESLint fails to load its configuration with TypeScript 7 installed as `typescript`. The same page offers running 6 and 7 side by side through a second package, `@typescript/typescript6`; that is an install the plan does not list and two compilers to keep in step, so it was not taken. |
| B2 | ESLint stays at 10.17.0, as the design names. | `eslint-config-next` supports ESLint 10 from 16.4.0. Three of its plugins do not yet list ESLint 10 as a peer, so `npm install` prints three peer-dependency warnings and still succeeds; lint runs clean. |

## The coordinator's call of 2026-12-18

Recorded by the builder of plan PR 2 from the coordinator's task, after the second review of pull request #4 asked for a yes or a no. It is the coordinator's call, not the owner's, and he can overturn it. It adds to the calls C1 to C3 above and replaces none of them.

| # | Call | Where it shows |
|---|---|---|
| C4 | A builder may change the description of its own pull request without asking first, to keep it true: once its live-run record is saved, and after every later commit. This is one more GitHub write than the plan names under "GitHub writes" in its rules for every pull request. A comment on a pull request, and every other write the plan does not name, still needs asking. | `AGENTS.md`, "Ask first"; [process/pipeline.md](process/pipeline.md), procedures 1 and 3 |

## The coordinator's call of 2026-12-18 on the template's cache

Recorded by the builder of plan PR 5 from the coordinator's task, after the review of pull request #7. It is the coordinator's call, not the owner's, and he can overturn it. It adds to the calls C1 to C4 and replaces one phrase of the design.

| # | Call | Where it shows |
|---|---|---|
| C5 | The cached template lives until the next deploy, not for hours. `templateHome()` uses Next.js's longest lifetime, `cacheLife('max')`: the database is asked again in the background after 30 days at the earliest, and a visitor waits for it only after a year without a deploy or a visit. This replaces "with a lifetime in hours" in design §6.3, because an hourly lifetime asked the database again every hour for rows only a deploy can change, and needed it after a day, against the promise of §10.3 that the cached template keeps serving with no database. | `src/server/data/index.ts`; [design](design.md) §6.3 and §10.3 |

## The first deploy, 2026-12-24

Recorded by the builder of plan PR 7 from the coordinator's task. It records what happened on 2026-12-24 (UTC) and an exception the owner made once. It replaces no entry: R4 stands.

| # | Decision | Where it shows |
|---|---|---|
| D6 | The owner asked the coordinator to do the first deploy for him ("làm giúp tôi đi") and approved a device login. This was a one-time exception to "agents never deploy" (R4), by the owner's word. The rule stands for everything else, and later changes go live by the coordinator's merge into `main` (N7). | [runbook](runbook.md), "The first deploy" |

What the coordinator did, in order:

1. Created the Vercel project `cho-may` on the Hobby plan, in the owner's Vercel team, connected to the GitHub repository.
2. Created the database through Vercel's Marketplace integration for Neon, plan Free, AWS `ap-southeast-1`, connected to Production only. This replaces steps 1, 2 and 4 of "The owner's steps at PR 6" in the [plan](plan.md): there is no separate Neon account, and the database is managed from the Vercel dashboard (**Storage**). With this integration, uninstalling it deletes the database, so the plan's "Uninstalling the Neon integration does not delete the database" no longer holds.
3. Added `CRON_SECRET` and `IP_HASH_SECRET` as sensitive Production variables, without printing them.
4. Deployed `main` at `096c87b` with Vercel's command-line tool.
5. Logged out and removed the tools.

Still the owner's to do, in the dashboards: the training-data opt-out, and limiting Vercel's GitHub app to this repository. Both are in the [runbook](runbook.md).

## Recorded by the builder of plan PR 7 on 2026-12-25

Builder's calls, made after the review of pull request #9. The owner or the coordinator can overturn either.

| # | Call | Why |
|---|---|---|
| B3 | The template's units sold and ratings (`sold_count`, `rating_sum`, `rating_count` in `seed/products.mjs`) have no order or review rows behind them yet. Plan PR 14 and plan PR 19, when they seed delivered orders and reviews, seed rows that add up to exactly these columns, or set the columns to what their rows add up to. | A product page must never show a count of ratings that its list of reviews does not match. |
| B4 | A catalogue photograph that is replaced gets a new file name. | `next.config.ts` tells browsers to keep `/catalog/*` for 30 days, as design §10 asks of photos, and the names carry no hash: a file changed under the same name could stay old for a returning visitor. |

## Recorded by the builder of plan PR 9 on 2026-12-26

Builder's calls, made while building search. The owner or the coordinator can overturn any of them.

| # | Call | Why |
|---|---|---|
| B5 | A search of the template is answered in code from the cached catalogue, by the rule pg_trgm uses, and never asks the database. `searchProducts` in `src/server/data/search.ts` asks the database with pg_trgm; it is for a visitor's own sandbox, where the database is awake anyway, from plan PR 10 on. This replaces "Matching uses `pg_trgm` word similarity" in design §6.6 for the template only. | Design §10.2 promises that anonymous pages never wake the database. A search that asked it would let anyone keep it awake with made-up queries: one every five minutes is 720 hours a month against 400 free ones. The limiter of §7.3 is itself a table in that database, and a cache keyed by the query can be filled without end. A test holds the two ways to the same answer in the same order. |
| B6 | The measure is pg_trgm's `strict_word_similarity`, and a title matches from 0.5, pg_trgm's own default for that measure. | Under plain `word_similarity` a three-letter query meets every word that shares its first two letters at 0.5 ("bag" finds "back", "basket" and "bamboo"), and "ca fe" meets "cà phê" at exactly 0.5, so no threshold keeps one without the other. The strict measure compares whole words: "ca fe" still scores 0.5 and a look-alike two or more letters longer than the query falls under it. One letter longer still matches ("tra" finds "Trầu bà"), and so does a query whose other word is wrong but no longer than the right one ("ca zz" finds "cà phê", "ca fee" does not); the golden cases state both. |
| B7 | `title_folded` holds the folded title and, after it, the folded English title when the product has one. Folding also turns every character that is not a letter from a to z or a digit into a space. | An English page shows English titles (N5), so "coffee" has to find "Cà phê". With only plain letters, digits and spaces stored, pg_trgm gives the same answer under every database locale, and the same answer as the code. |

## Recorded by the builder of plan PR 10 on 2026-12-26

Builder's calls, made while building the sandbox. The owner or the coordinator can overturn any of them.

| # | Call | Why |
|---|---|---|
| B8 | The search limit of design §7.3 counts the database search of a visitor's own sandbox (`searchWithinLimit` in `src/server/data/search.ts`). A search of the template has no limit in the application. | Counting is a write to `rate_limits`, so a counted search wakes the database. B5 and design §10.2 keep anonymous pages off the database, and a counter would undo that: one made-up search every five minutes would keep it awake all month. A search of the template costs what any other page costs, a function call and a pass over 48 titles in memory, with the query cut to its longest length. The layer in front of anonymous traffic is Vercel's rate-limit rule, the owner's click (design §7.3). |
| B9 | 400 sandboxes alive at once stands. | Measured on 2026-12-26: one sandbox is 119 rows and about 57 kB in the database, indexes included, so 400 alive are about 22 MB of the free gigabyte. Storage would allow many times more. The number is kept because every later plan pull request adds tables to a sandbox, and a test fails when 400 alive would pass 100 MB. |
| B10 | Every read checks the expiry inside its own query (`stillOpen` in `src/server/data/sandbox.ts`), not once when the visitor is recognised. | Design §4 says every lookup checks it. A read that forgets the check fails the test that tries every read against an expired sandbox. |
| B11 | An address is counted by its network: an IPv4 address as it is, an IPv6 address by its first 64 bits, an IPv4 address written inside an IPv6 one as the IPv4 address. A value that is not an address shares one key with every other such value. Only the keyed hash (HMAC-SHA-256 with `IP_HASH_SECRET`) is stored. | One home line holds 2^64 IPv6 addresses, so a limit per single address would not limit anyone there. A value that cannot be read as an address is limited together with all the others, never let through. |
| B12 | `CRON_SECRET` and `IP_HASH_SECRET` are read where they are used, not when the application starts, and each has to be at least 16 characters. Without `CRON_SECRET` the clean-up route answers 401 to everyone; without `IP_HASH_SECRET` no sandbox is made. | A check at start would take the whole read-only site down over a missing variable. Refusing only the action that needs the secret keeps the catalogue serving. The owner's steps ask for 32 characters; 16 is the floor here so that a shorter one, which nobody can read back, does not switch the demo off silently. |
| B13 | A counter is removed when the next window of the same key starts, and by the clean-up once it is older than the longest window, a day. | Otherwise one address searching for a day would leave 1,440 rows, and many addresses that many each. This way a key holds one row. |

## Recorded by the builder of plan PR 11 on 2026-12-26

Builder's calls, made while building sessions and accounts and settling what plan PR 10 carried. The coordinator's task asked for a per-address cap and prefix-level keying; the numbers are the builder's. The owner or the coordinator can overturn any of them.

| # | Call | Why |
|---|---|---|
| B14 | An IPv6 address is counted by its first 48 bits. This replaces "by its first 64 bits" in B11; the rest of B11 stands. | A home line or a free tunnel is routinely given a whole /56 or /48, which under B11 was 256 or 65,536 keys for one person. The price: every visitor inside one /48 shares the limits of one address. |
| B15 | One address holds at most 5 sandboxes alive at once (`sandboxesAlivePerAddress` in `src/server/data/limits.ts`). | 5 an hour is 120 a day, so four addresses could hold all 400 places for a day. With the cap it takes 80. A visitor behind a shared address who meets it is told so and keeps browsing; "start over" gives a place back at once. |
| B16 | The counters of sandbox creation are spent inside the transaction that makes the sandbox, so a refused or failed attempt spends none. A window is taken from the database's clock, as clean-up is. | Review of pull request #12, findings 5 and 6. |
| B17 | `/api/ready` answers only to `Authorization: Bearer` with `CRON_SECRET`. Anyone else gets 401 and the database is not asked. | It asked the database for anyone: one request every five minutes kept it awake all month, 720 hours against 400, and a suspended database also stops deploys. |
| B18 | A session token is 256 random bits followed by a seal, an HMAC-SHA-256 of them under `IP_HASH_SECRET` with its own label. A cookie without a right seal is nobody's and is never looked up. The database still holds only the SHA-256 of the whole token. | Without the seal any made-up cookie cost a database lookup on every page, the same hole as B17. It is a second use of one secret, so the owner sets no new one; changing that secret ends every session. |
| B19 | Signing out keeps the visitor in their sandbox with nobody signed in: a session row without a user. "Start over" is what leaves the sandbox. | An account lives in one sandbox, and the session is the only thing that says which. A sign-out that dropped it would leave the account the visitor just registered out of reach. |
| B20 | Sign-in is counted twice, 10 per 15 minutes each: for the address, and for the account (sandbox and email). Registration is counted per sandbox, 5 an hour, every attempt. A visitor without a sandbox gets the answer of a wrong password with no password work and no query. | The count per address bounds the scrypt work; the count per account bounds guessing and does not depend on any header. An email is kept in a counter only as a keyed hash. |
| B21 | The client's address is read from `x-real-ip` alone. | Vercel documents it as the client's public address and overwrites what a client sends ([request headers](https://vercel.com/docs/headers/request-headers)). On another host the proxy in front has to set it, or a client chooses its own key and only the limits that need no address hold: 120 sandboxes an hour, 400 alive, sign-in per account, registration per sandbox. |
| B22 | A visitor with a sandbox still gets the catalogue pages of the cached template in plan PR 11. The first plan pull request whose mutation changes what a catalogue page shows reads the visitor's own sandbox there, behind the same boundary the demo bar uses. | Nothing built so far can make a sandbox's catalogue differ from the template's, so the pages would show the same rows at the cost of a database read and a second rendering of every page for every anonymous visitor. |

## Recorded by the builder of plan PR 11 on 2026-12-26, after the review of pull request #13

Builder's calls, made while answering the review. The owner or the coordinator can overturn either. Both add to an entry above and replace none.

| # | Call | Why |
|---|---|---|
| B23 | A session token also carries the second its sandbox ends, under the same seal as its 256 random bits: `<random>.<end>.<seal>`. A token whose end has passed is nobody's and is never looked up. This adds to B18. | Review, M1: the seal alone held for ever, so every token the server had ever issued still cost one lookup on every page. What remains: a token that was replaced by a role switch, or whose sandbox was started over, passes the seal until its end, at most 24 hours, and costs a lookup that finds nothing. |
| B24 | All password work together is bounded: 30 hashes an hour, for sign-in and registration, every visitor and every address counted as one (`passwordWork` in `src/server/data/limits.ts`). It is counted after the limits of B20 and just before the hash, and it reads no header. This adds one row to the limits of design §7.3. | Review, M2: one hash is about a quarter of a second of function time (measured on the GitHub runner; not on Vercel). The limits of B20 bound guessing, not cost: one address could reach 65 to 90 hashes an hour, three to four of the month's four free CPU hours, and with a header a client could set there was no bound at all. At 30 an hour the worst month is 21,600 hashes: about 1.4 hours at the measured time, 3 hours if Vercel is twice as slow. **What it costs a real visitor:** anyone who wants to can use the 30 up, and then both forms tell everybody "too many people are signing in and registering right now, pick a role in the bar or try again in an hour" until the hour turns. The one-tap roles do not hash and go on working. The number is the builder's. |

## Asked of the owner on 2026-12-26, before plan PR 11 merges — NOT YET ANSWERED

The coordinator has put these two to the owner. Neither is accepted by this entry. His words are recorded in a section of their own under this one when the coordinator passes them on.

| # | The question | What the review found |
|---|---|---|
| O1 | Do you accept that anyone can use up the database's free hours for the month, once plan PR 11 is live? | Review, H1. One request every five minutes keeps the database awake: 744 hours a month against 400 free. Two requests do it. A POST of the demo bar's form with no cookie reaches the database whether it is let in or refused, because the limits are counted there. A page asked for with a token that is still alive reaches it too, which costs one tap a day. From about day 17 the database is suspended until the month turns: the demo rests, the catalogue keeps serving from cache, nothing is charged, and deploys stop, because the build migrates first. Nothing in the application stops it, and Vercel's rate-limit rule does not see one request in five minutes. The public `/api/ready` gave the same result for a plain GET until this pull request closed it (B17). |
| O2 | Is five the right number of sandboxes one address may hold at once (B15)? | Review, M5. Behind one shared IPv4 address, an office or a phone carrier, the sixth visitor is refused for up to 24 hours. A visitor who loses the cookie (a private window, an answer lost on the way) holds a place until it expires. A higher number makes the demo easier to fill: at 5 it takes 80 addresses to hold all 400 places, at 10 it takes 40, at 20 it takes 20. |

## Answered by the owner on 2026-12-26, before plan PR 11 merges

Recorded by the builder of plan PR 11 from the coordinator's task, which passed the owner's words on (item 71, event e2556). It answers rows O1 and O2 of the section above, which stays as it was asked. Question and answer are as he read and gave them, in Vietnamese.

| # | Asked | The owner's words | What it settles |
|---|---|---|---|
| O1 | "Anh chấp nhận rủi ro database bị giữ thức tới hết giờ miễn phí (demo nghỉ tới đầu tháng sau) chứ?" | "Chấp nhận, làm tiếp" | He accepts the risk the review names H1: anyone can keep the database awake until the month's free hours are used, and the demo then rests until the next month. Nothing in the application is changed for it. |
| O2 | "Giới hạn sandbox cùng lúc cho mỗi địa chỉ mạng là bao nhiêu?" | "5 (như đang làm)" | Five sandboxes alive at once for one address stays, as built: B15 is confirmed. |

The number in B24, 30 passwords an hour, was not put to him and stays the builder's call.

## Recorded by the builder of plan PR 12 on 2026-12-26

Builder's calls, made while building the cart. The owner or the coordinator can overturn any of them. None replaces an entry above; B22 stands.

| # | Call | Why |
|---|---|---|
| B25 | Changes to a cart are counted for each sandbox: 120 a minute, every add, change and remove that passes validation (`cart` in `src/server/data/limits.ts`). This adds one row to the limits of design §7.3. | A cart change is a write a stranger can trigger. The rows are bounded without it, one line for each product and buyer, at most ten of a product; the count bounds how often they can be rewritten. 120 a minute is two taps a second, more than a person makes on the stepper. The number is the builder's. |
| B26 | A visitor with no session who taps "Thêm vào giỏ" becomes the demo buyer by the function the bar's "Người mua" uses (`enterAs`), so every limit of plan PR 10 and 11 applies: 5 an hour and 5 alive for an address, 120 an hour, 400 alive. The cookie is kept before the product is added, so a refused product leaves no sandbox without its visitor. A visitor signed out inside a sandbox becomes that sandbox's demo buyer; no new sandbox is made. | Design §4 names adding to the cart as one of the moments that make a sandbox. A second way to make one would need its own limits. |
| B27 | A cart request names a product by its slug, the name its address already carries; no id leaves the server. The cart takes the price, the stock and the status from the visitor's own sandbox, in the statement that writes and in the page that shows it. The catalogue pages still show the cached template (B22): the buy box sets its stepper by the stock that page shows, and the server refuses by the sandbox's. | No cart change alters what a catalogue page shows, so B22's condition is not met by this pull request; plan PR 14 lowers stock and plan PR 17 lets a seller edit, and either meets it. A slug that the sandbox no longer has is refused as "no longer for sale", which is true of that sandbox. |
| B28 | The header's account link reads the visitor's name once they are signed in, and still leads to the sign-in form. The header counts units, not lines. | There is no account page before plan PR 16; the sign-in form is where a visitor changes account. Counting units makes every add change the count, which is the plan's visible result. |
| B29 | The cart page has no "order" button until plan PR 15, and one line says the step opens in the next update. A line whose product is no longer sold, or whose stock fell under the quantity, stays in the cart with a note and counts only for what can be bought. | A button to a page that does not exist is half-finished; a cart with no word about ordering looks broken. Removing a line behind the buyer's back would hide what happened. |

## Recorded by the builder of plan PR 12 on 2026-12-26, after the review of pull request #14

Builder's calls, made while answering the review. The owner or the coordinator can overturn either. Both add to an entry above and replace none.

| # | Call | Why |
|---|---|---|
| B30 | The header counts what can be bought of the cart, as the cart's own summary does: nothing of a product that is no longer sold, and no more of a line than its stock. This adds to B28. | Review, Low 6: the header summed what the cart holds and the summary what can be bought. They agreed only as long as no stock fell and no product was hidden, which plan PR 14 and plan PR 17 end. |
| B31 | "Thêm vào giỏ" from a visitor with no session, for a product the template does not list, is refused as "no longer for sale" and makes no sandbox. This adds to B26. | Review, Low 7: a new sandbox is a copy of the template, so such a product cannot be in it; the answer is known without the database. A visitor who has a session is not held to the template: their sandbox is asked. |

## Recorded by the builder of plan PR 13 on 2026-12-26

Builder's calls, made where design §5.3 leaves a rule open. The owner or the coordinator can overturn any of them. None replaces an entry above.

| # | Call | Why |
|---|---|---|
| B32 | In `src/domain` an amount is a whole number of đồng from 0 to 2,147,483,647, what the database's `integer` column holds. A price with a fraction, a negative amount, a quantity under 1 or a sum past that limit is refused with an error, never rounded or cut. Money is divided in one place, `portion` in `src/domain/money.ts`, in exact integers, and always rounded down. | A discount times a subtotal passes 2^53, where JavaScript's numbers stop being exact; one test shows such a product. A rule that rounded a wrong input would hide the caller's mistake in a total. |
| B33 | A percentage code is rounded down to whole đồng. When a discount is shared between shops, the đồng that rounding leaves over go one each to the largest remainders, and equal remainders are served in cart order. | Design §5.3 says "by largest remainder" and leaves a tie open. Cart order is the one order every caller has, so the same cart always splits the same way. |
| B34 | Free shipping reads a shop's own subtotal before any discount, and a code never takes anything off the shipping fee. A code worth more than the cart leaves the fee to pay. | Design §5.3: shipping is 0 "when that shop's subtotal reaches 99.000 ₫", and "no voucher discounts more than the subtotal". |
| B35 | A code is on from the instant it starts and off from the instant it ends. A code with several things wrong gives one reason, the first in the order of design §5.3: not active, not started, ended, no use left, used by this buyer, under the minimum spend. A date or a count that cannot be compared refuses the code. A refused code takes nothing off: `priceCheckout` answers with the prices without it and the reason, and what the checkout page does with that is plan PR 16's. | "Inside its dates" does not say which end counts. A single reason is what a form can show. |
| B36 | Only the seller moves an order forward (confirm, ship, deliver); an admin only cancels, and a buyer never marks an order delivered. The role handed to `canTransition` is the part the actor plays in that order (its buyer, the seller whose shop it is from, or an admin), not the role of the account: a seller who buys from another shop is that order's buyer. Whether the actor is that buyer or that seller is the data layer's to check. | Design §3.1 to §3.3 give each role its moves; §3 lets a seller buy. With the account's role, a seller could confirm an order of a shop that is not theirs. |
| B37 | The product and shop tables hold only the moves design §5.3 names. "Take down an active product" (§3.3) and sending a rejected product in again have no row yet: the state a take-down ends in is not written anywhere. Plan PR 17 and plan PR 21 add those rows in `src/domain/states.ts`, a path their sections do not list. | A move that is not in the table is refused, so a row left out is safe; a row that guessed could let a seller put a taken-down product back on sale. |

## Recorded by the builder of plan PR 13 on 2026-12-26, after the review of pull request #15

Builder's calls, made while answering the review. The owner or the coordinator can overturn any of them. B40 replaces one sentence of B33 and B42 replaces the list of moves in B37; the rest of both stands.

| # | Call | Why |
|---|---|---|
| B38 | A change to a hidden product's title, description or photos sends it back to pending, as it does for a product on sale, and `hidden → pending` is a row of the product table. Once an admin approves it, it is on sale; the seller hides it again if it should stay hidden. This adds to design §5.3, which names only the product on sale. | Review, must-fix 1: a seller could hide a product, change what it shows and show it again, and no admin had seen the change. Design §3.2 says such a change waits for approval. |
| B39 | Only a change of price, deal price or stock applies at once. Every other change is reviewed: the category, and any field whose name the rule does not know. | Review, finding 2: an edit of a field the rule did not know went through unreviewed. Design §3.2 names what applies at once and is silent about the category, which falls on the reviewed side. The price: a seller who moves a product to another category waits for an approval. |
| B40 | Between equal remainders the shop whose id sorts first, as plain text, is served first. Every shop of a checkout hands its id to the rules, and two orders of one shop in a checkout are refused. This replaces "equal remainders are served in cart order" in B33. | Review, finding 3: in cart order the same shop took 5.261 ₫ or 5.260 ₫ depending on where it stood in the list, so the share a page shows and the share the transaction stores could differ by one đồng. Amounts alone cannot settle it: two shops with the same subtotal are told apart only by who they are. |
| B41 | A price is at least 1 ₫. A deal price is at least 1 ₫ and under the price. A fixed code is worth at least 1 ₫. Anything else is refused. This adds to B32. | Review, finding 4: a deal price of 0 priced an order at its shipping fee alone, and one above the price charged more than the price. The database's checks say the same (design §5.2); the rules no longer lean on them. |
| B42 | Moves that have no row yet, each refused until it is decided: an admin taking down a product on sale (the state it ends in is written nowhere); a rejected product sent in again; a rejected shop applying again, which has no way back today because a user has one shop. This replaces the list of moves in B37. The "May touch" lines of plan PR 17 and plan PR 21 do not list `src/domain/states.ts`, where such a row goes: the coordinator's call. | Review, finding 7. A row left out is the safe direction: the move is refused. |

## Recorded by the builder of plan PR 14 on 2026-12-26

Builder's calls, made while building the order tables and the checkout transaction. The owner or the coordinator can overturn any of them. B45 replaces one phrase of design §5.4; none replaces an entry above, and B3 stands.

| # | Call | Why |
|---|---|---|
| B43 | The demo buyer and the demo seller start with a demo wallet of 2.000.000 ₫, each with the ledger entry that put it there, and with one saved address. Nobody else in the template has either, and an account a visitor registers starts at 0 ₫ with no address: it can order by cash on delivery. No money here is real (C1). | Only the three demo accounts can be entered: the other seeded sellers have no password. An admin cannot shop. Whether registering should fill a wallet is a change to `src/server/data/users.ts`, which plan PR 14 does not list. |
| B44 | The checkout orders the cart the database holds. A caller sends the address, the payment method and the key of the press, and nothing else is read: no product, quantity, price or total. A cart with a line that cannot be bought whole (no longer sold, of the buyer's own shop, more than is left) is refused as a whole and nothing is written; no line is dropped or cut behind the buyer's back. | Design §5.4, step 1, and B29, which keeps such a line in the cart with a note. A total a caller sent could only be compared, never used; no page sends one yet, so none is compared. |
| B45 | Rows are locked in one order: the sandbox (`FOR KEY SHARE`), the buyer (`FOR NO KEY UPDATE`), then the cart's products by id (`FOR NO KEY UPDATE`). This replaces "`SELECT … FOR UPDATE`" in design §5.4, step 1. A later transaction that locks more than one of these rows takes them in this order. The shop's row is read in the same statement and not locked. | The lock is the one an `UPDATE` of stock or of the wallet takes itself: two checkouts queue on it just the same, and a cart line being added, whose foreign key takes `FOR KEY SHARE`, is not held up. The sandbox comes first so that a sandbox being removed makes the checkout wait and then find nobody, instead of failing on a foreign key. A shop suspended in the same instant can still receive the order that was already on its way; no rule of the database is broken by that. |
| B46 | The key of a press is a UUID, kept with the checkout and unique for one buyer of one sandbox. A key used before answers with the checkout it made the first time, whatever else the second request says, and is looked up before the hour's limit is counted. The same key from another buyer, or from the same user id in another sandbox, is a key of their own. | Design §5.4, step 4. Buyers have the same ids in every sandbox, so the sandbox is part of who a key belongs to. A double press at the limit must still be told its order went through. |
| B47 | A checkout's own sums go through the same bound as every amount (B32): orders that add up past 2.147.483.647 ₫ are refused as a whole, as is anything the money rules refuse. | Review of pull request #15, nit: two orders that each fit could add up past the `integer` column, and the database's error would have been a server error. |
| B48 | Checkouts are counted for each sandbox, 20 an hour (design §7.3): every press that passes validation from an actor who may shop, whether or not it ends in an order. | The limit bounds work, and a refused checkout has locked and read as much as an accepted one. |
| B49 | `checkouts` has no `voucher_id` yet, and `discount_vnd` is 0 on every row: the column arrives with the `vouchers` table it points at, in plan PR 16. `products.sold_count` is not raised by a checkout. A ledger entry always moves money: a payment is below zero, a refund above. | Design §5.4, step 3, lists what a checkout changes, and units sold is not on it; B3 leaves that count to the pull request that seeds delivered orders. A checkout a code brings to 0 ₫ will have to write no ledger entry: for plan PR 16. |
| B50 | An address is a recipient of at most 60 characters, a telephone number of 10 or 11 digits that starts with 0, a line of at most 200 characters, and one of the 34 provinces and cities of Nghị quyết 202/2025/QH15 (`provinces` in `src/server/data/address.ts`). An order keeps the address as it was typed for it; the buyer's saved address becomes the last one ordered to. | Design §5.1 and §7.1. The checkout form of plan PR 15 cannot add to the data layer, so the list it offers lives where it is checked. The seeded telephone numbers start with 01, a range no Vietnamese number has used since 2018, and the seeded streets are named after the shop. |
| B51 | The plan's script is `seed/demo-order.test.ts`, run by Vitest: `node --env-file=.env.example node_modules/vitest/vitest.mjs run seed/demo-order.test.ts --reporter=verbose`. It orders in a database of its own on the server `DATABASE_URL` names, and refuses any host but this machine. | The data layer is TypeScript and Vitest is the one tool here that runs it. As a test it also runs in every `integration` check, so what it prints is in every kept log. |
| B52 | 400 sandboxes alive at once stands (B9). | Measured on 2026-12-26: a new sandbox is 123 rows and about 61 kB (4 rows and 4 kB more than before), so 400 alive are about 23 MB. A checkout of two lines from two shops adds 7 or 8 rows and 2,7 kB; a full cart, 48 lines from six shops, 62 rows and 18 kB. Today stock never comes back, so the 1.146 units of the seed bound what one sandbox can order: about 4.400 rows and 1,3 MB at the very worst, 530 MB if all 400 did it. **Once stock can come back** (a cancelled order in plan PR 16, a seller's stock in plan PR 17) the bound is the limit of B48 alone: 480 checkouts a day of up to 18 kB, 8,8 MB a sandbox, which 400 sandboxes would not fit. That pull request has to bound it. |

## Recorded by the builder of plan PR 14 on 2026-12-26, after the review of pull request #17

Builder's calls, made while answering the review. The owner or the coordinator can overturn either. Both add to an entry above and replace none.

| # | Call | Why |
|---|---|---|
| B53 | In a checkout the buyer's row is locked before the cart is read, never after. This adds to B45. | Review, Medium 1: only the products are locked and read again. A cart read before the buyer's lock keeps the lines it saw, so two presses of one buyer under two keys, as from two tabs, would order and charge one cart twice. A test that holds both presses inside their transactions, and two planted cases, hold it. |
| B54 | Carried to plan PR 16, to be in place before a cancelled order returns stock: a bound on the checkouts of one sandbox's lifetime, read under the buyer's lock, with its test; and one refund for an order, held by a unique index as one payment for a checkout is. This adds to B52. | Review, Medium 2 and Low 4. The cost test measures a sandbox with no orders, so from plan PR 15 on no check holds the worst case, and plan PR 15 cannot touch the data layer. A double press on "cancel" must not refund twice. |

## Answered by the owner on 2026-12-26, on the coverage check of plan PR 13

Recorded by the builder of plan PR 23 from the coordinator's task, which passed the owner's words on from the tracking item. Plan PR 13 merged as pull request #15 with one check of its entry not enforced, "line coverage of `src/domain` at least 95 %": Vitest measures coverage only with a provider package, and that entry installs nothing. The coordinator put the install to the owner. The question's own wording was not passed on; his answer is as he gave it, in Vietnamese.

| # | Put to the owner | The owner's words | What it settles |
|---|---|---|---|
| O3 | Whether to install the dev package `@vitest/coverage-v8`, so that CI can hold the 95 % | "Cài, làm thành một PR nhỏ riêng" | Install it, as a small pull request of its own. That pull request is plan PR 23 in the [plan](plan.md): the one package, pinned at 5.1.2, the version of the installed Vitest, as a dev dependency. It approves no other install. |

## Recorded by the builder of plan PR 15 on 2026-12-26

Builder's calls, made while building the checkout page and the end-to-end harness. The owner or the coordinator can overturn any of them. B55 narrows B22 and B59 replaces one sentence of B29; none replaces any other entry above, and B44, B46, B48 and B54 stand.

| # | Call | Why |
|---|---|---|
| B55 | B22 comes due for the product page, and only there. Once a visitor has a sandbox, the price, the stock and the buy box of a product page are read from it (`readOffer` in `src/server/data/catalog.ts`): one query, asked for a slug the template lists and for a visitor who has a session, so a visitor without one still costs the database nothing. The cart and the checkout already read the sandbox. **What still shows the cached template to a visitor with a sandbox:** the home page with its "Còn … suất" on the deal cards, the category, shop and search pages, the four related products under a product, the best sellers under an empty cart, and a product page's title and description. This narrows B22. | An order lowers stock, and the buy box offered what the server then refused. Nothing a visitor can do before plan PR 17 changes a price, a title or which products are on sale, so the lists would show the same rows at the cost of a read and a second rendering of every card; the pull request that lets a seller edit has to read them from the sandbox. |
| B56 | The confirmation is `/checkout/done?id=<checkout>`: the id is a query parameter, not a part of the path. It is held to a UUID before any query (`myOrders` in `src/features/checkout/mine.ts`). An id that is not one, or that is not a checkout of the visitor's own, gets a page that says so, with status 200 like every other page that is not found here. | With Cache Components a path the build did not list gets a stored page of its own on its first visit ([ISR with Cache Components](https://nextjs.org/docs/app/guides/incremental-static-regeneration-cache-components)), so every made-up id would have added an entry. A query parameter is read for the request alone: there is one prerendered shell, and nothing of a visitor is in it. |
| B57 | A press orders only what the page showed. The form carries a mark, the SHA-256 of the bill as the server priced it for that rendering. The action prices the cart again and compares (`orderAsShown`): a cart that can be ordered and no longer matches is refused as "changed", nothing is ordered, and the page is read again. The browser sends no amount and the mark is only compared; `placeOrder` still works out every price itself (B44). **What it leaves:** the compare runs just before the transaction, not inside it. A change committed in the few milliseconds between the two is ordered at the server's prices. Only the visitor can make such a change, from a second tab or a script of their own. | The plan section and the coordinator's task give this pull request no path into `src/server/data/checkout.ts`, where a compare under the buyer's lock would close that gap. Carried to plan PR 16, which edits `placeOrder` for vouchers: hand it the mark and compare after the cart is read under the lock. |
| B58 | The key of a press is made on the server for each rendering of the form (`randomUUID` in `myCheckout`). The form keeps it through a refusal that wrote nothing and through an answer that never came, and gets a new one whenever the page is rendered again. A cart that cannot be ordered at the press (empty, a line gone or short) is still handed to `placeOrder`, which writes nothing for it and answers a key that was used before with the order it made (B46). | A visitor whose order went through and whose answer was lost presses again with the same key: the cart is empty by then, and the answer is the first order's confirmation. An end-to-end test loses the answer on purpose and holds the stock to having fallen once. |
| B59 | What a press shows. While it is on its way the button is busy and a line says "Đang đặt hàng, xin chờ một chút…"; a second press of the button sends nothing. If the database fails or no answer comes back, the form says that it is not known whether the order went through and that pressing again cannot order twice; the form, what was typed, the key and the mark stay as they are. Every other refusal says what is wrong beside the button, and the page is read again when the cart may have changed. The cart page now takes its sums from `src/domain` and leads to the checkout only when every line can be bought whole; a sum past what an amount may be is shown as "—". This replaces "The cart page has no 'order' button until plan PR 15" in B29. | The coordinator's task asks what a slow or failed transaction shows. A request that fails would otherwise reach Next.js's own error page, and the form with its key would be gone. |
| B60 | The bound on the checkouts of one sandbox's lifetime (B54) is not added here. The limit in force is B48's: 20 presses an hour for a sandbox that reach `placeOrder`. A press refused as "changed" is refused before `placeOrder` and is not counted; it costs two reads, as a page view of the same visitor does. | The bound has to be read under the buyer's lock inside `placeOrder`. It stays with plan PR 16, before a cancelled order returns stock. |
| B61 | The end-to-end tests are `e2e/*.e2e.ts`, run by `npm run e2e` against the built app at 390 × 844 and 1440 × 900. Playwright 1.65.1 asks for Chromium revision 1255, as the plan says: the shared host already has it, so nothing is downloaded there, and CI fetches the same revision. Each test sends an address of its own in `x-real-ip`, from the range kept for documentation (2001:db8::/32). `package.json` holds `playwright-core` to 1.65.1 with an `overrides` entry. | Vitest runs every `*.test.ts` and `*.spec.ts` it finds, so the files have a name of their own. A browser sends no `x-real-ip`, so without one every test would count as one visitor and the sixth would be refused (B15). `@axe-core/playwright` asks for `playwright-core` as a peer, and npm had brought 1.66.1 in beside the 1.65.1 that `@playwright/test` pins: two versions, and a failing typecheck. |
| B62 | The header's cart link has a space between its label and its count. | The axe scan this pull request adds found it at 1440 × 900 with a cart that is not empty: the link showed "Giỏ hàng" and "2" with nothing between, so its name, "Giỏ hàng, 2 sản phẩm", did not hold the text it shows (WCAG 2.5.3). `src/ui/Header.tsx` is not on this section's list; the plan's own check could not pass without it. |

## Recorded by the builder of plan PR 16 on 2026-12-26

Builder's calls, made while building the buyer's orders, cancel and voucher codes, and settling what plan PR 14 and plan PR 15 carried. The owner or the coordinator can overturn any of them. B63 replaces one phrase of B46, B64 replaces "What it leaves" in B57 and one sentence of B60, B65 settles B52, B54 and B60, B66 adds to B45; none replaces any other entry, and B3 stands.

| # | Call | Why |
|---|---|---|
| B63 | A key that was used answers with its first checkout only while the buyer's cart is empty. With anything in the cart it is refused as "placed": nothing is ordered, the form says the earlier press already placed its order and leads to the list of orders, and the page is read again with a new key. This replaces "whatever else the second request says" in B46. | Review of pull request #20, finding 3: a visitor who filled the cart again in another tab and pressed the old form got the first order's confirmation for a cart that was never ordered. A press whose answer was lost still finds its order: the cart is empty then. |
| B64 | The compare of a press with what its page showed is inside `placeOrder`: the form's mark is handed to it and compared with the bill it prices from the rows it has just locked (`seenAs` in `src/server/data/checkout.ts`). The read before the transaction is gone. A press refused as "changed" has passed the hour's limit and is counted. This replaces "What it leaves" in B57 and the sentence about "changed" in B60. **What it leaves:** the lines of the cart are read under the buyer's lock and are not locked themselves. A line added while the transaction runs stays in the cart; a quantity changed while it runs is ordered as the page showed it. Either way what is ordered is what was compared. | Review of pull request #20, finding 2. |
| B65 | One sandbox places at most 20 checkouts in its life (`checkoutsPerSandbox` in `src/server/data/limits.ts`). They are counted as the last step of the transaction, with the sandbox's row taken `FOR NO KEY UPDATE`, so two buyers of one sandbox cannot both take the last place; the 21st is refused as "spent" and nothing of it is written. This settles B52, B54 and B60, and replaces "read under the buyer's lock" in B54: buyers of one sandbox hold different locks, and one sandbox can register 120 buyers a day. | With stock coming back, only this bounds what a stranger can write. Measured on 2026-12-26 in a database of its own: a new sandbox is 128 rows and about 65 kB; one that has placed all 20, each a cart of all 48 products paid from the wallet, and cancelled every order, holds 1.484 more rows and 0,84 to 0,86 MB over three runs, dead rows included. 400 alive at that worst are 350 to 356 MB, under half the free gigabyte, which `sandbox.test.ts` now holds on every run. The same test measured 553 MB at 40 checkouts, and at 25 it measured 394 MB on the build host and 453 MB in CI, too near the 512 MB it holds. A visitor who meets the bound presses "Làm lại từ đầu". The number is the builder's. |
| B66 | Rows are locked in this order by every transaction that touches an order: the sandbox (`FOR KEY SHARE`), the buyer, the order, the products by id, the code, and last, in a checkout only, the sandbox's own row to count (B65). This adds to B45. A seller's move in plan PR 19 locks the order's row; a seller's or an admin's cancel returns stock and money, so it locks the buyer first, whom it reads from the checkout before it locks anything. | The coordinator's task: a cancel that meets a seller's status change must wait and then decide from the committed state. `checkout.test.ts` holds a cancel against a seller's uncommitted "shipping": it waits, then is refused. `FOR KEY SHARE` does not conflict with the counting lock, so no two of these transactions wait on each other in a circle. |
| B67 | A buyer cancels an order of their own while `canTransition` of `src/domain/states.ts` lets its buyer: pending or confirmed. One transaction returns every unit to stock, moves the order to cancelled with its event, and refunds an order the demo wallet paid: exactly its own total, its share of a code already taken off, with one ledger entry. A code stays used: the buyer does not get its use back, and the other orders of the checkout keep their shares. No reason is asked of a buyer. An order that is already cancelled answers as cancelled and nothing is written again. Another buyer's order, the same id in another sandbox and an id that does not exist are all "missing". Cancels are counted for each sandbox, 60 an hour (one more row for design §7.3). | Design §5.3: "Each order can then be cancelled and refunded on its own", and a code is valid only when "unused by this buyer"; nothing there gives a use back, and giving it back would let one code be spent again and again. "Forbidden" would tell a stranger the order exists. |
| B68 | A code is 3 to 20 letters and digits, typed in any case and stored in capitals. The checkout page takes it from its address (`?code=`), read for that request alone, and shows the bill with it taken off or the reason it is refused; the form carries it only once it is applied. A code that is typed and not applied is applied by the next press, not ordered. One answer, "there is no such code", is given for a code nobody has, a code only another sandbox has and text that is no code. A code that stops being usable between page and press is refused as "voucher" inside the transaction, where its row is locked after the products. | The page must show the discount before the press, so that a press orders only what was shown (B57). A code is hostile input: nothing but its normalised form is looked up, and only in the actor's sandbox. |
| B69 | The template holds five codes, with the rules the golden set prices under the same names: `MAY10`, `GIAM20K`, `TET7`, the ended `HETHAN` and the used-up `HETLUOT`. The three usable ones run from 30 days before the seed's date to ten years after it. The seconds a copy's times are moved by are now measured on `created_at` columns alone. | A copy moves every time forward to now, and a code that ended in the future would have counted as the template's newest moment and pulled every product's age with it. Ten years keeps a code usable both in a copy, whose dates are moved, and in a sandbox that is handed the rows unmoved (B71). |
| B70 | The database itself now holds: a ledger entry is only ever added (the template's are rewritten by the seed alone); a wallet is the sum of its entries, checked when a transaction that changed either commits; an order is the sum of its lines and a checkout the sum of its orders, checked when the transaction that places them commits; the amounts, the shop and the buyer of a placed checkout, order and line never change; one refund for an order. Migration `0006_vouchers.sql` first gives every wallet that held more than its entries the entry it lacked. **Not held:** a line added to or removed from an order by a later statement; that a refund equals its order's total. | Review of pull request #17, Low 3 and Low 4, and the coordinator's task. Each is one trigger or index and costs one or two small reads for a transaction that already touches those rows. The checks at commit are `DEFERRABLE` triggers, so a transaction may write its rows in any order. |
| B71 | **When a deploy adds seeded rows to sandboxes that are already alive.** A new table of seeded rows is named in `addedSinceSandboxesBegan` in `seed/run.mjs`: the build, after writing the template, hands the template's rows of that table to every sandbox alive that has none. A new column or new rows in a table sandboxes already hold are filled by the pull request's own migration, or the page says what is missing. Applied here: `vouchers` is handed on, and `0006_vouchers.sql` repairs the ledger (B70). **What it leaves:** a sandbox made by the old deployment in the minute or two between the build's seed and the switch has no codes; its checkout says "no code can be used right now", and it ends within 24 hours. | A live finding: a visitor whose sandbox was older than plan PR 14's deploy saw a wallet of 0 ₫ and no saved address. Rows handed on are not moved in time, which is why the seeded dates must hold unmoved (B69). |
| B72 | The order list shows ten orders to a page with a count for each state; asked for one checkout it shows all of that checkout's. The state and the page come from the address: a state that is not one of the five shows every order, a page that is not a whole number from 1 to 1.000 shows the first, a page past the last shows the last. One order is `/orders/detail?id=<order>`, a query parameter held to a UUID before any query, as B56 did for the confirmation. | Review of pull request #17, Low 8. An address is typed by anybody; none of it reaches a query unparsed, and none of it is an error. |
| B73 | A checkout that a code brings to 0 ₫ and that is paid from the wallet writes no ledger entry, and cancelling it refunds nothing; its orders are "paid" and then "refunded" all the same. `readCheckout` answers "nobody" for a suspended buyer or an ended sandbox, as `placeOrder` does. | B49: a ledger entry always moves money. Review of pull request #17, Low 7. |
| B74 | An empty checkout and an empty cart of a visitor who has orders say how many and lead to the list, instead of speaking of a first press. The confirmation leads to the list too. | Review of pull request #20, finding 4: after an answer was lost and the page reloaded, nothing showed that the order existed. |

## Recorded by the builder of plan PR 16 on 2026-12-26, after the review of pull request #21

The coordinator's two calls were passed on in the task that answered the review; they are his, not the owner's, and he can overturn them. The rest are builder's calls, made while answering the review. B75 adds to B64 and B68, B76 replaces the measured figures of B65 and adds to it, B77 adds to B71, B78 adds to B70; none replaces any other entry.

| # | Call | Why |
|---|---|---|
| C6 | B67 stands: a cancelled order's code stays used, and the cancel dialog says so. | The review put it to the owner's side as a call that changes what a visitor can do; the coordinator kept it. |
| C7 | A sandbox that is alive at the deploy and already holds 20 checkouts or more is "spent" from the deploy on: its old checkouts count. | Accepted by the coordinator. Such a sandbox ends within 24 hours, and "Làm lại từ đầu" gives a new one at once. |
| B75 | The mark of a checkout page covers what a press of its form sends: every line, price, fee and sum, and the code only once it is applied. A code the page refused is no part of it. A press from a page that shows a refused code therefore orders the bill that page showed, without the code. The field compares what is typed with the code in the address: emptied and applied, it takes the code out of the address. This adds to B64 and B68. | Review, finding 1, reproduced in a browser: the page hashed the refused code into its mark while the form sent none, so every press was answered "changed", with a message that was untrue, and nothing on the page could clear it. The codes the page offers lead there by themselves when the cart is under their minimum. |
| B76 | The checkouts of a sandbox are counted twice: once before the cart is read, so a sandbox at its bound writes nothing, and once last under the sandbox's own lock, as B65 says. The worst case is now measured with the longest address the rules take (60 and 200 characters of three bytes each): one sandbox at its bound holds 1.484 rows of orders and 0,94 to 0,97 MB over three runs, 388 to 400 MB for 400 alive on the build host. This replaces the figures of B65; the number 20 stands. | Review, findings 2 and 7: a spent sandbox could still write and roll back 62 rows a press, 20 times an hour, and the first measurement used a 14-character address. |
| B77 | The seed's hand-on locks the sandboxes it writes for, so one that is removed in the same moment is skipped or waits, and the build no longer fails on its foreign key. A table leaves `addedSinceSandboxesBegan` in the first pull request after its own deploy is a day old, and at the latest before anything lets a visitor remove such rows: `vouchers` leaves it no later than plan PR 21, which lets an admin remove codes. This adds to B71. | Review, finding 6. |
| B78 | A wallet is also held to its entries when a user is made, not only when a wallet or an entry changes. **Still not held, and carried:** the amounts of a placed order have no exception for the template, so the pull request that seeds delivered orders (B3) adds one with its own migration if it ever changes a seeded amount; the database role that owns the tables can switch a trigger off, and a table can be emptied past a row trigger. A second role is the owner's to create, and a statement that names emptying a table needs his approval in this file first. This adds to B70. | Review, finding 10. No query takes text from a request into SQL: every one is parameterised. |

## Recorded by the builder of plan PR 17 on 2026-12-26

Builder's calls, made while building the seller's shop, products and stock, and settling what plans PR 11, 13 and 15 carried. The owner or the coordinator can overturn any of them. B79 settles B22 and replaces "What still shows the cached template" in B55; B80 decides two of the three moves B42 left open; none replaces any other entry, and B27, B38, B39, B45 and B66 stand.

| # | Call | Why |
|---|---|---|
| B79 | **B22 comes due in full.** Once a visitor has a sandbox, every page of the catalogue is read from it: the home page, a category, a shop, the search, a product with its related products, and the best sellers under an empty cart. The template's page, written ahead of any visit and the same for everybody, stands in first and is marked `data-standing-in`; one answer made for that request alone, with the address's query and what the cart holds, takes its place (`Visitors` in `src/features/catalog/Visitors.tsx`); nothing inside the stand-in is read later, so a page holds each form once ahead and once for the request. **What a page view costs the database:** nothing for a visitor without a sandbox, as before; the function renders the template's page a second time for them, which makes the home page 12 kB heavier on the wire (38 kB compressed against 26 kB), a product page and a search 3 kB, and a category or shop page no heavier, measured against the live site on 2026-12-26. For a visitor with a sandbox, one query for who they are and one for the cart, as before, and now four for the catalogue (categories, shops, products, photographs) or three for the home page's shelves. `readOffer` and `ownOffer` are gone, so a product page asks one query fewer than it did. The slug of an address is looked for in what was read and reaches no query. A search by a visitor with a sandbox matches in memory, over that catalogue, with the function the template's search uses; `searchWithinLimit` and the 60 a minute of design §7.3 still count a search asked of the database, which no page asks. **What it leaves:** the title and description of the browser tab come from the template, because Next.js does not let a page's metadata read the cookie while the rest of the page is written ahead: in its own sandbox a renamed shop keeps its old name there, and a product only the sandbox has is titled "not found". Carried to plan PR 21, which is the first to put such a product on sale. | A seller's new price, hidden product and renamed shop changed what these pages must show; plan PR 21's approvals will add pages the template has no address for. The stand-in is why no page of a sandbox is ever written to a shared cache: `e2e/seller-boundaries.e2e.ts` asks every page as the seller, as a visitor of another sandbox and as nobody, on the built app. |
| B80 | **Two of B42's moves get their rows** in `src/domain/states.ts`. A rejected product goes back to pending at its seller's hand, by an edit that changes what was reviewed (title, description, photographs or category); a new price or stock alone leaves it rejected, and the reason is cleared when it is sent in. A rejected shop goes back to pending at the hand of its owner, who is still a buyer, with the same shop row and new words. A new product is stored as pending, the `draft → pending` row; no draft is ever stored. An admin's take-down still has no row: plan PR 21. A seller's change to the shop's name, words, province or picture is not reviewed. | Design §3.2 says what waits for approval: "a new product, or a change to its title, description or photos". Sending the same refused text in again would ask the admin the same question; design §3.2 names products, not shops, among what is reviewed, and a sandbox is private. |
| B81 | Only an account with the seller's role creates and changes products. A buyer who asked for a shop stays a buyer until an admin approves (design §3.2) and lists nothing meanwhile; the page says the approval comes with a later update and names the Seller role of the bar. A seller's shop and products are found by the owner the session names, never by an id of the request; a product is named by its slug (B27), and another seller's, another sandbox's and one that does not exist are all "missing". For a seller the header's account link leads to the seller area. | Plan PR 20 and 21 bring the admin who approves. With products in shops that wait, 120 registered buyers a day could each fill a shop. |
| B82 | **Limits, one more row for design §7.3 and four bounds** (`src/server/data/limits.ts`): 30 seller changes a minute for a sandbox, every create, save, hide, show, delete, shop save and shop request that passes validation; 12 shops in a sandbox; 20 products in a shop; 4 photographs for a product; stock from 0 to 9.999. A title is 1 to 80 characters, a description 1 to 500, a shop's name 1 to 40 and its words 1 to 300, counted after tidying. The shop count is read with the sandbox's row held, the product count with the shop's row held. **Measured on 2026-12-26** in a database of its own, three runs: a shop filled to 20 with the longest text the rules take in three-byte letters and four photographs each, every shop opened, adds 46 rows and 48 kB to a sandbox; with the 20 checkouts of B65 on top, 400 such alive are 379 to 416 MB on the build host. The checkout bound stays 20, and `sandbox.test.ts` holds the sum under 512 MB on every run. **Carried to plan PR 21:** a product a seller wrote cannot be ordered before an admin approves it. From then a title of 80 three-byte letters is copied into every order line: up to 230 kB more for a sandbox at its checkout bound, 92 MB for 400. That pull request has to measure it, and lower a bound if it must. | The coordinator's task asks for the three limits and what a full sandbox costs. Without the shop bound, 120 buyers a day could each leave a shop row with 1 kB of text. Rows rewritten by 30 changes a minute are reclaimed by the database's own vacuum and are not in the measure. |
| B83 | **Stock and orders.** The product form carries the stock it showed; a save moves the locked row by the difference between that and what was typed, never below 0 nor above 9.999, so units ordered or returned between the form and the save are neither lost nor invented. A seller's change takes its rows in the order of B66: the sandbox (`FOR KEY SHARE`), then the one product (`FOR NO KEY UPDATE`, `FOR UPDATE` to delete); creating a product holds the shop's row instead. A product that was ever ordered is not deleted: one on sale is hidden, a hidden one stays hidden, and one that waits or was rejected is refused, because no row of the state table leads from there to hidden. | The coordinator's task. A stock written as typed would overwrite an order placed a moment earlier. `pending → hidden` would be a way round the review, since a seller may put a hidden product back on sale. |
| B84 | **Text a seller types** goes through `tidyText` of `src/domain/text.ts` before it is measured or stored: composed letters, every run of spaces, line breaks, control and format characters (zero-width and right-to-left marks among them) as one space, at most three marks stacked on a letter. It is stored as plain text and written by React as text; a title is folded for search by the same `fold` as every title. A changed title or description drops the seeded English one, so what was typed shows in both languages. A slug is made on the server: the folded name cut to 48 characters, a hyphen and five characters of chance; it is never one the template uses, is tried again when the sandbox already holds it, and stays when the name changes. Slugs live only under `/p/` and `/shop/`, where no other route is. `src/app/globals.css` lets a word too long for its line break anywhere inside `main`. **What it leaves:** an emoji joined from several by a zero-width joiner falls apart into its parts; a title in a script `fold` does not know is found by no search. | The coordinator's task: stored text is hostile. The wrapping rule is one line for every page that shows such text; the captures of 14 pages were compared pixel by pixel with and without it, and nothing moved. |
| B85 | **Photographs.** The library is the 48 photographs of the template's products, each with the words written for it. A request names photographs by their names there; a name the library does not list is refused, and no address a browser sends is stored or shown. A shop has a picture from the same library: `shops.picture`, added by `0007_seller.sql`, which also gives the six seeded shops theirs in every sandbox, the ones alive at the deploy included. The shop's page shows it. | Design §3.2 lists the shop picture; uploads are plan PR 18. A column a live sandbox lacks is filled by the pull request's own migration (B71). |
| B86 | Planted cases: `sandbox-filter-dropped-from-offer` is removed with the read it broke; `hidden-product-edited-without-review` and `search-query-not-cut` are made again for the lines as they are; seven are new, the plan's `seller-ownership-check-dropped` among them. `src/ui/Dialog.tsx` takes any content as the label of its button, and `src/ui/Field.tsx` has a `TextArea`. | A dialog's button names the product it is about for a screen reader. |

## Recorded by the builder of plan PR 17 on 2026-12-26, after the review of pull request #22

The coordinator's calls were passed on in the task that answered the review; they are his, not the owner's, and he can overturn them. The rest are builder's calls, made while answering the review. B87 adds to B82 and B83; B88 adds to B79; none replaces any other entry.

| # | Call | Why |
|---|---|---|
| C8 | The two state rows of B80 are confirmed: a rejected product is sent in again by its seller's edit of what was reviewed, and a rejected shop applies again at its owner's hand. The 24 paths outside the section's "May touch" and the removed planted case `sandbox-filter-dropped-from-offer` are accepted. | The review left the two rows to the coordinator, as B42 said; the removed case broke a read that no longer exists. |
| C9 | What a page view of a visitor with a sandbox now takes from the database (B88) is accepted under the owner's O1: he accepted that the free database can be used up and that the demo then rests until the next month. A cache for a sandbox's catalogue is carried to plan PR 21. | Review, finding 3. The coordinator's reading of O1, which was asked about the database's hours; the transfer limit ends the month the same way (design §10.1). |
| B87 | **One rule for stock's upper bound: a product holds 0 to 9.999, everywhere.** The database holds it (`products_stock_within_its_bound`, added by `0008_stock.sql`). A cancel returns its units up to the bound and no further; a seller's save was already cut at it. Units a cancel would carry past 9.999 are not kept. The form's own stock is therefore always one the rules take; a save refused for the stock the form showed is now said under the stock field, not in a line that names nothing. This adds to B82 and B83. | Review, finding 1, reproduced first: a buyer's order of two, the seller's stock set to 9.999 and the buyer's cancel left 10.001 in the row, and the form then refused every save. A cancel that failed at the bound would keep a buyer from their refund; a seller who set 9.999 with two units out has said how many there are. |
| B88 | **What a page view takes from the database, measured** on 2026-12-26 with a counting proxy between the built app and Postgres 18 on the build host, six runs each, no TLS: for a visitor with a sandbox a category, shop, product or search page 35,5 kB sent by the database and 5,0 kB sent to it; the home page 6,1 kB and 4,8 kB; an empty cart 36,3 kB and 8,7 kB; the order list 1,6 kB; a page outside the catalogue 0,8 to 0,9 kB. A visitor without a sandbox: 0 bytes on every page. Before this pull request each of these pages took about 1 kB. The free database sends 5 GB a month (design §10.1): about 150.000 catalogue page views, which one cookie can ask for at two a second in 21 hours; no limit counts a GET. **No cache is built here.** Next.js keeps a `'use cache'` entry made at request time in the memory of one server instance, and its documentation for the installed version says that on a serverless host such entries typically do not last between requests, that some hosts do not store them at all, and that dropping a tag on one instance "does not affect others". A catalogue kept that way would either save nothing or show a seller's new price, or a stock an order has just lowered, late on another instance; a test on the build host, which runs one instance, could not see it. The shared kind (`'use cache: remote'`) needs the host's own cache store, which is the owner's to switch on and no agent's to try. **For plan PR 21:** that store, or a lighter read for the listing pages: 14 kB of the 35 are the two descriptions of every product, which only a product page shows. | Review, finding 3, and the coordinator's task: measure first, build a cache only if it is small and provably safe. It is small; it is not provable here. |
