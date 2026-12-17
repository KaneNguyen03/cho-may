# Chợ Mây build plan

From an empty repository to a live site in 23 pull requests, numbered 0 to 22 in landing order. Each does one thing, shows a result, carries its own tests and names what it installs. The design is [design.md](design.md) (§ numbers point into it); the choices still open are N1 to N12 in [decisions.md](decisions.md).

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
| Before PR 1 | Answers N5 (language) and N6 (licence); lets the look-variants pull request (#1) merge | PR 1 adds the licence file and copies the hero photo from `design/looks/img` |
| Before PR 2 merges | Protects `main` (pull request and green checks required) and `qa-logs` (no force-push, no deletion), or tells the coordinator to | Repository settings are not an agent's to change |
| Before PR 6 | Answers N7 (live on merge, or by hand), N8 (preview deployments) and N12 (region) | They go into `vercel.json` and into the database he creates |
| At PR 6 | Creates the Neon project, imports the repository into Vercel, links them, sets two secrets, redeploys | First deploy: read-only and hidden from search engines |
| Before PR 10 merges | Answers N1 (private sandbox per visitor) | After this merge a stranger can write data, inside their own sandbox |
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
| 1 | `chore(repo): Next.js skeleton, look A tokens and CI` | 0, #1, N5, N6 | yes |
| 2 | `chore(harness): agent rules, guards and kept test logs` | 1 | |
| 3 | `feat(db): catalogue schema, local Postgres and the template seed` | 1 | |
| 4 | `feat(ui): design system from look A` | 1 | yes |
| 5 | `feat(shop): app shell, languages and the home page` | 3, 4 | yes |
| 6 | `chore(deploy): Vercel configuration and the first deploy` | 5, N7, N8, N12, **owner** | yes |
| 7 | `feat(catalog): the full seed with licensed photos and a credits page` | 5 | yes |
| 8 | `feat(shop): category, shop and product pages` | 7 | yes |
| 9 | `feat(search): product search without diacritics` | 8 | yes |
| 10 | `feat(sandbox): a private demo sandbox for every visitor` | 9, **N1** | |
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

By phase: foundations (1 to 4), a live read-only shop (5 to 9), the sandbox and accounts (10 and 11), buying (12 to 16), selling (17 to 19), administering (20 and 21), launch (22). The site is on the internet from PR 6, so every later merge can be seen on a phone the same day.

**If the owner chooses otherwise.** N1 "one shared market": PR 10 becomes a timed reset of the whole database and `sandbox_id` is dropped from PR 3 on. N5 "Vietnamese only": PR 5 drops the English dictionary and the language in the address. N3 "no uploads": PR 18 ships with the route switched off and no Blob store. N2 "no registration": PR 11 drops the two forms and PR 17's "open a shop" starts from the demo buyer.

---
