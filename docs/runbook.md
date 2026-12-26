# Runbook

How Chợ Mây goes on the internet, what to look at each month, and how to bring it up somewhere else. Every step here is yours; agents never deploy, never touch Vercel or Neon, and never see a value you type. The first deploy was the one exception, at your request; it is recorded in [decisions](decisions.md), D6.

The choices behind it are in [decisions](decisions.md): a change goes live when the coordinator merges into `main` (N7), only `main` deploys (N8), and both halves run in Singapore (N12).

## The first deploy

Done on 2026-12-24 (UTC) by the coordinator, after you asked for it and approved a device login. It did not follow the steps the plan gave for PR 6: the database was created through Vercel's Marketplace integration for Neon, not in a Neon account of your own, so it is managed from the Vercel dashboard.

### What exists

- The Vercel project `cho-may`, on the Hobby plan, in your Vercel team, connected to the GitHub repository. `main` at `096c87b` was deployed with Vercel's command-line tool; every later change goes live when the coordinator merges it.
- The database: Neon through Vercel's Marketplace, plan Free, AWS `ap-southeast-1` (Singapore), connected to the project for Production only. Vercel sets the connection variables the build reads.
- `CRON_SECRET` and `IP_HASH_SECRET`, sensitive Production variables. Nobody printed them; nobody can read them back.
- The coordinator logged out of Vercel and removed the tools afterwards.

### Still yours, in the dashboards

Labels are as Vercel's and GitHub's documentation gave them on 2026-12-22, not checked by clicking. If a screen differs, stop and ask rather than guess.

1. **Training data.** On `vercel.com`: **Team Settings** (not Account Settings), then **Data Preferences**, and switch from Opt-In to Opt-Out. Vercel trains models on Hobby content until you do, and cannot take back what it has used.
2. **Vercel's GitHub app.** On GitHub: your profile picture, **Settings**, **Applications**, **Installed GitHub Apps**, then **Configure** next to Vercel. Under **Repository access** choose **Only select repositories**, leave only `cho-may` selected and press **Save**. A Vercel project of yours that deploys another repository stops deploying when you take that repository away; keeping it is your choice.

### The database, from the Vercel dashboard

Labels are as Neon's documentation of the [Vercel-managed integration](https://neon.com/docs/guides/vercel-managed-integration) gave them on 2026-12-25, not checked by clicking. There is no Neon Console sign-in of your own: everything starts in Vercel.

- **Storage**, then the database: its status, plan and connected projects. **Open in Neon** opens the same database in Neon's console, in an organization named after your Vercel team.
- Optional, so the month's free hours last longest: **Storage**, the database, **Settings**, **Change Configuration**, and set the compute size to the smallest. The change applies to every database of the integration.
- To connect the database to the project again: **Storage**, the database, **Projects**, then **Update Project Connection** in the **⋮** menu, or **Connect to Project** when none is listed. Production only.

### Worth knowing

- **Uninstalling the integration deletes the database** and all its data, and so does **Delete Database** in its **Settings** (Neon keeps a deleted project for 7 days). **Remove Project Connection**, in the project's **⋮** menu under **Projects**, takes the variables away and keeps the database.
- Each new secret is a random string of at least 32 characters made on your own machine, for example with `openssl rand -base64 32`, added in the project's **Settings**, **Environment Variables**, for **Production** only.

## After the first deploy

Each answers one of the checks of plan PR 6. Use a private tab, so that being signed in to Vercel cannot make a protected address look public. The address is `cho-may.vercel.app`; a longer address with a random part, as in **Deployments**, belongs to one deployment and may ask strangers to sign in to Vercel.

- `https://cho-may.vercel.app` shows the home page in Vietnamese, with no Vercel sign-in.
- `https://cho-may.vercel.app/api/ready` answers 401 with an empty page. From plan PR 11 it says `ready` only to a request that carries `CRON_SECRET`, so that nobody can keep the database awake by asking.
- On a computer, not the phone: `curl -sI https://cho-may.vercel.app/vi | grep -i x-robots-tag` prints `x-robots-tag: noindex`. It prints the same for `https://cho-may.vercel.app/hero-cho.jpg` and `https://cho-may.vercel.app/no-such-page`.
- After a push to a branch other than `main`, **Deployments** shows no deployment for it.

## Every month

Past a free-tier limit a feature stops until the next month; nothing is charged. The limits are in [design](design.md), section 10.

- Vercel: **Usage** in the dashboard sidebar. Each metric has its own chart.
- Neon: in the Vercel dashboard, **Storage**, then **Usage**. The same numbers are in Neon's console, through **Open in Neon** (see "The database, from the Vercel dashboard"), where **Monitoring** has the graphs.

## When a build fails

A failed build leaves the previous deployment serving. Open the failed deployment in **Deployments** and read the last lines of its log. Match the first row that fits.

| The log says | What it means |
|---|---|
| `build stopped: DATABASE_URL is not set` | The database is not connected to the project, or not for Production: connect it again, as in "The database, from the Vercel dashboard" |
| `build stopped: the template has no rows in …` | The merged change emptied the template; nothing was written. Revert it |
| `because:` and the word `quota` | Neon's free compute or transfer for the month is used up. The change is not at fault: do not revert it. Builds stop until the month turns, and the site keeps serving its pages. **Storage**, then **Usage**, shows it |
| `because:` and `password authentication failed`, `ENOTFOUND`, `ECONNREFUSED` or `ETIMEDOUT` | The build could not reach the database. The change is not at fault. If you changed anything in **Storage**, undo it or connect the database again, as in "The database, from the Vercel dashboard". Then **Redeploy** |
| `build stopped: Failed query:` and a migration's SQL, then `because:` and a Postgres error | A migration of the merged change failed, and none of its migrations was applied. The previous deployment keeps serving. Fix the migration in a new pull request; see "Undoing a change that carried a migration" |
| `build stopped:` after `migrations applied` | Writing the template failed and was rolled back. The migrations stay, and the previous deployment works with them. The rest of the line says why |
| An error after `template written` | `next build` failed; the database is migrated and still works with the previous deployment |

A database that is only asleep is not a cause: Neon wakes it within seconds when the build connects.

## Undoing a change that carried a migration

**A `git revert` cannot undo plan PR 9 (search) once it has deployed, and it cannot deploy.** Two things stop it:

- Its migration, `0001_search.sql`, leaves `products.title_folded` as `NOT NULL` with no default. A reverted seed writes its products without that column, so the build stops after `migrations applied` and nothing new goes live.
- The `migrations` guard refuses any pull request that deletes or changes a merged migration, and a revert deletes `0001_search.sql`.

The undo is one of these:

- **Instant Rollback, by the owner.** On the project's overview page in the Vercel dashboard, the Production Deployment tile has **Instant Rollback**; choose the previous deployment, **Continue**, then **Confirm Rollback**. The previous deployment reads neither new column and works on the migrated database. On the Hobby plan only the deployment just before the current one can be chosen, so roll back before another merge. Afterwards Vercel stops putting new merges live until a deployment is promoted: **Manage** on the same tile, choose it, **Confirm** ([Instant Rollback](https://vercel.com/docs/instant-rollback)).
- **A fix forward**: a new pull request that repairs what is wrong and leaves the migration in place.

The same holds for every later migration that adds a column the seed must fill.

Plan PR 10 (the sandbox) carries `0002_limits.sql`, which only adds the table `rate_limits`. Nothing in the database stops an older build, but the `migrations` guard still refuses a revert, because a revert deletes that file. The undo is the same two: Instant Rollback, or a fix forward that takes the code out and leaves the migration. The table then stays, empty and unused; dropping it is a new migration that needs your approval in [decisions](decisions.md).

Plan PR 11 (sessions and accounts) carries `0003_sessions.sql`, which only adds the table `sessions`, its two foreign keys and one index. It is the same case as `0002_limits.sql`: an older build works on the migrated database, a revert cannot deploy because it deletes the file, and the undo is Instant Rollback or a fix forward that leaves the table in place, empty and unused.

Plan PR 14 (orders) carries `0005_orders.sql`, which only adds four types, the tables `addresses`, `checkouts`, `orders`, `order_items`, `order_events` and `wallet_entries`, their keys and one index. It is the same case as `0002_limits.sql`: an older build reads none of them and works on the migrated database, a revert cannot deploy because it deletes the file, and the undo is Instant Rollback or a fix forward that leaves the tables in place. Its seed also gives the template's demo buyer and demo seller a demo wallet of 2.000.000 ₫ and an address. After a rollback the older build copies those wallets into new sandboxes without their ledger entries and addresses, which it never reads; such a sandbox ends within 24 hours like any other.

Plan PR 16 (orders, cancel and codes) carries `0006_vouchers.sql`. It adds one type, the tables `vouchers` and `voucher_redemptions`, the column `checkouts.voucher_id`, which may be empty, and one index; it writes one ledger entry for every wallet that held more than its entries added up to; and it adds the triggers that hold the ledger and the sums (decision B70). It removes and rewrites nothing. An older build works on the migrated database: it reads none of the new tables, and everything it writes passes the triggers. A revert cannot deploy, because it deletes the file; the undo is Instant Rollback or a fix forward. After a rollback the older build makes new sandboxes without codes, which it never reads.

Plan PR 17 (the seller's shop and products) carries `0007_seller.sql`. It adds one column, `shops.picture`, which may be empty, and fills it for the six seeded shops in every sandbox, the template and the ones alive included. It removes and rewrites nothing else. An older build works on the migrated database: it never reads the column and copies the template without it. A revert cannot deploy, because it deletes the file; the undo is Instant Rollback or a fix forward.

It also carries `0008_stock.sql`, which adds one check: a product's stock is at most 9.999 (decision B87). No row of a seeded or a live sandbox is above it. An older build works on the migrated database; the undo is the same.

**When a deploy adds seeded rows.** Sandboxes that are alive were copied from the template as it was. A new table of seeded rows is handed to them by the build itself, right after it writes the template (`addedSinceSandboxesBegan` in `seed/run.mjs`; decision B71). A sandbox made by the old deployment in the last minute before the switch misses them and ends within 24 hours.

## After plan PR 11 goes live

From this merge one tap by a stranger makes the server write about 119 rows. Use a private tab.

- The home page shows a dark green bar above the header with three roles. Tapping one names you ("Bạn là Người mua thử") and shows the time left; tapping another keeps the same demo; "Làm lại từ đầu" brings the first bar back.
- While you are signed in on the phone, on a computer: `curl -s https://cho-may.vercel.app/vi | grep -c 'Bạn là'` prints 0, five times running. Your name is in no page that somebody else is sent. The `cache-control` header alone does not show this: the static part of a page may be sent as `public` while the bar is streamed after it.
- `https://cho-may.vercel.app/api/ready` answers 401.
- **The address header.** Limits per address trust `x-real-ip` as Vercel sets it ([request headers](https://vercel.com/docs/headers/request-headers)); no agent has seen it in production. To check that a client cannot choose it: from one machine, enter and start over five times, then send a sixth entry that carries a made-up `x-real-ip`. It must be refused ("Từ mạng của bạn đã mở đủ số bản demo"). One `curl` cannot do this: a tap is a POST of the bar's own hidden fields, read from the page first, as `formIn` and `send` in `src/app/[locale]/page.test.ts` do. No script for it is in the repository yet; the coordinator runs it after the merge. If the sixth is let in, the per-address limits can be walked around, and only the limits that need no address hold: 120 sandboxes an hour, 400 alive, 30 passwords an hour.
- When both forms say "Lúc này có quá nhiều lượt đăng nhập và đăng ký": 30 passwords were worked on within the hour, by everyone together (decision B24). It ends by itself when the hour turns, and the three roles of the bar are not affected. If it keeps coming back, somebody is using it up on purpose.
- Optional, yours: Vercel's one rate-limit rule (**Firewall**, then **Rules**) on `POST` requests is the only thing that refuses a request before it costs a function call. It has to leave `/api/cron/` alone.

## After plan PR 15 goes live

From this merge a stranger can place orders inside their own demo: stock falls and a simulated wallet is debited there, and nowhere else. No money is real. Use a private tab on the phone.

- Add two products from two shops, open the cart, press "Đặt hàng", press "Đặt hàng" again on the next page: the confirmation shows two orders. Open one of the products again: it has that many fewer left. In a second private tab the same product still shows the template's number.
- Press "Đặt hàng" twice as fast as you can: one confirmation, and the stock has fallen once.
- **How long a press takes** has never been measured against the hosted database. On a computer, with the browser's network panel open, the one `POST` to `/vi/checkout` is the press: about twenty statements in a row, from the function to the database and back. If the database was asleep, the first one waits for it to wake. While it runs, the button is busy and a line says "Đang đặt hàng, xin chờ một chút…". If no answer comes, the page says so and that pressing again cannot order twice.
- **Add `e2e` to the required checks of `main`.** It is a repository setting, so it is yours: on GitHub, the repository's **Settings**, then **Branches** (or **Rules**), the rule for `main`, and add the check named `e2e` to the list of required status checks. The labels are from GitHub's documentation, not checked by clicking. Until then a pull request can merge with the end-to-end tests red.
- Undoing this change is a plain revert: it carries no migration.

## After plan PR 16 goes live

From this merge a stranger can cancel their own orders, which returns stock and a simulated refund inside their own demo, and can use five seeded discount codes. No money is real. Use a private tab on the phone.

- The deployment's build log says `migrations applied` and `template written: … wallet_entries 2, vouchers 5`.
- Add two hats and a coffee filter, open the checkout, type `may10` and press "Áp dụng mã": the summary shows "Giảm giá (MAY10) −27.900 ₫" and each shop its share. Pay from the wallet. The footer's "Theo dõi đơn hàng" now opens the list with both orders.
- Open one order, press "Hủy đơn này", then "Hủy đơn": it says the order is cancelled and what came back to the wallet; the product page shows its stock again. Press the browser's back button and try again: nothing is refunded twice.
- Ask for that order's address with no cookie, and from a second private tab: both must say "Không tìm thấy đơn hàng này" and hold no name or address. If one does, roll back at once.
- Type `HETHAN`, press "Áp dụng mã": the field says the code has ended. Press "Đặt hàng": the order is placed without a code, at the total the page showed.
- A sandbox that was open before the deploy: its checkout lists the three codes too. If it lists none, the hand-on did not run: the visitor's "Làm lại từ đầu" gives a new sandbox that has them.
- **One demo places 20 checkouts in its life** (decision B65). The 21st press says so and names "Làm lại từ đầu". The next day, read the storage figure in **Storage**, then **Usage**: the worst case this bound allows measured 388 to 400 MB for 400 demos on the build host (decision B76).
- If a press of "Đặt hàng" or "Hủy đơn" answers "Chưa nhận được trả lời" every time for one visitor only, the database is refusing a sum (decision B70). The function's log names the rule, for example `users_wallet_is_its_entries`. Nothing was written; the visitor's "Làm lại từ đầu" clears it. Tell the coordinator.

## After plan PR 17 goes live

From this merge a stranger, as the seller of their own demo, types a shop's name and words and a product's title and description, and chooses photographs from the site's own library. Only that demo shows them. Use a private tab on the phone.

- The deployment's build log says `migrations applied`.
- Tap "Người bán" in the bar, then your name in the header: the seller area shows the shop "Mây Tre Lá" with its picture and 12 products on sale.
- "Hồ sơ gian hàng": change the name, save. Open "Xem gian hàng như người mua": the new name is there. In a second private tab the shop still has its old name, and `curl -s https://cho-may.vercel.app/vi/shop/may-tre-la | grep -c '<the new name>'` prints 0, five times running. If it ever prints 1, roll back at once: a page of one demo reached somebody else.
- "Sản phẩm", "Thêm sản phẩm": fill the form, choose two photographs, send. The list shows it as "Chờ duyệt". It is on no page of the market until plan PR 21 gives an admin the approval; that is intended.
- Edit a product's price: the product's page shows the new price at once. Edit another product's name: it says the product waits for approval again and has left the market.
- A demo that was open before the deploy: its six seeded shops show their pictures too (the migration fills them). A demo made in the minute or two while the deploy was building was copied by the old build, without the pictures: its six shops show none for its 24 hours, and that is expected. If a demo made after the deploy shows a shop without a picture, tell the coordinator.
- **What one demo can hold now** (decision B82): 12 shops, 20 products in a shop, 30 seller changes a minute. The worst case measured 379 to 416 MB for 400 demos on the build host; the next day, read the storage figure in **Storage**, then **Usage**.
- **What a page view takes from the database** (decisions B88 and C9): 35 kB for every category, shop, product and search page of a visitor who has a demo, nothing for a visitor who has none. The free database sends 5 GB a month, about 150.000 such page views, and is suspended past it until the month turns. The next day, and in the monthly look, read two figures: Neon's **Monitoring** page for the data it sent, and Vercel's **Usage** for active CPU, and set both against the day's page views. Nobody has measured either on the hosted site.
- A buyer who asks to open a shop is told it waits and that approving comes with a later update. That is the page saying what is missing, not a fault.

## The daily clean-up

From plan PR 10. `vercel.json` asks Vercel to call `/api/cron/cleanup` once a day at 20:00 UTC, 03:00 in Vietnam; on the Hobby plan the call comes some time within that hour. The route removes the sandboxes that have expired, with everything in them, and the counters of windows long over. It never touches the template or a sandbox that is still alive.

- Vercel sends `Authorization: Bearer` with the value of `CRON_SECRET`. Anyone else gets 401 and nothing else, and the database is not asked.
- Where to look, as Vercel's documentation gives it, not checked by clicking: the project's **Settings**, then **Cron Jobs**, lists the job and its last runs.
- If its runs show 401, `CRON_SECRET` is missing for Production or shorter than 16 characters: set it again as under "Worth knowing" and redeploy. Nothing is lost meanwhile: an expired sandbox cannot be reached, and expired ones are also removed whenever a new one is made.
- The same holds for `IP_HASH_SECRET`: without it, or with one shorter than 16 characters, no sandbox is made and the catalogue keeps serving.

## Bringing the site up elsewhere

Vercel may remove a Hobby deployment. The repository and these steps are enough on any host with Node 26 and Postgres 18.

1. Create a Postgres 18 database and copy its connection string.
2. `git clone https://github.com/KaneNguyen03/cho-may.git && cd cho-may && npm ci`
3. `read -rs DATABASE_URL && export DATABASE_URL`, then paste the string and press Enter. It stays out of the shell's history. If the host gives a pooled and a direct string, do the same for `DATABASE_URL_UNPOOLED` with the direct one.
4. `npm run build:production` migrates, writes the template and builds.
5. `npm start -- -p 3000`, behind the host's HTTPS.
6. Set `CRON_SECRET` and `IP_HASH_SECRET`, each a different random string of at least 32 characters, for example from `openssl rand -base64 32`.
