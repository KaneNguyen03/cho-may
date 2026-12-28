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
- On a computer, not the phone, **until the launch**: `curl -sI https://cho-may.vercel.app/vi | grep -i x-robots-tag` prints `x-robots-tag: noindex`, and the same for `https://cho-may.vercel.app/hero-cho.jpg` and `https://cho-may.vercel.app/no-such-page`. From the launch on it prints nothing: see "The launch" below.
- After a push to a branch other than `main`, **Deployments** shows no deployment for it.

## Every month

Past a free-tier limit a feature stops until the next month; nothing is charged. The limits are in [design](design.md), section 10.

- Vercel: **Usage** in the dashboard sidebar. Each metric has its own chart.
- Neon: in the Vercel dashboard, **Storage**, then **Usage**. The same numbers are in Neon's console, through **Open in Neon** (see "The database, from the Vercel dashboard"), where **Monitoring** has the graphs.

## The label of a visitor's pages

A page that belongs to one visitor (the cart, the checkout, the orders, the seller and admin areas, sign-in and register), and any page asked for with the session cookie, is sent with `Cache-Control: private, no-store`: two rules in `next.config.ts`. A page of the template asked for without the cookie keeps the host's own label, so the host still serves it from its cache and the database stays asleep.

Why: read on the public site on 2026-12-27, a request with a session was sent its pages with `cache-control: public, max-age=0, must-revalidate`, the label of the prerendered part the host keeps. Nobody else was handed such a page, and a cache that keeps the rules may not reuse it. `private, no-store` says the same to a cache that does not, and to the browser's own Back after "Đăng xuất" or "Làm lại từ đầu".

**Read on the live site on 2026-12-27, right after the merge that carried the rules (decision B150): the host puts the rule's label on the response.** With a session, `/vi`, `/vi/cart`, `/vi/orders`, `/vi/c/thu-cong` and `/vi/seller` said `private, no-store`. Without one, `/vi` and `/vi/c/thu-cong` still said `public, max-age=0, must-revalidate` with `x-vercel-cache: HIT`, and `/vi/cart`, `/vi/orders` and `/vi/seller` said `private, no-store` and were still `HIT`.

To read it again after any change to `next.config.ts` or to the hosting, on a computer:

1. With a demo: open `https://cho-may.vercel.app/vi` in a private tab, tap "Người mua", and in the browser's developer tools (Network) reload `/vi` and a product, then `/vi/cart` and `/vi/orders`. Each response's `cache-control` should read `private, no-store`. The first two are pages of the template: with a session they carry the visitor's own bar, cart count and stock.
2. Without a demo: `curl -sI https://cho-may.vercel.app/vi/cart | grep -i -E 'cache-control|x-vercel-cache'` should print `private, no-store` and `HIT` or `PRERENDER`, and the same line for `/vi` should print `public, max-age=0, must-revalidate` and `HIT` or `PRERENDER`.
3. The same addresses asked without the cookie hold nothing of the demo.
4. A day later, **Usage**: compare the day's function invocations with the day before. A page view with a demo started a function before the rules too, so the figure to watch is the one for visitors without a demo: it should not have risen.

How to read it. `/vi` without a demo no longer `HIT` or `PRERENDER`, or no longer `public`: revert the change. `/vi/cart` without a demo no longer `HIT` or `PRERENDER`: remove the first rule (the seven folders) and keep the second, which is the one that protects a visitor's page. A label that is `public` again with a session: say so to the coordinator; nothing is then worse than before the rules.

## When a build fails

A failed build leaves the previous deployment serving. Open the failed deployment in **Deployments** and read the last lines of its log. Match the first row that fits.

| The log says | What it means |
|---|---|
| `build stopped: DATABASE_URL is not set` | The database is not connected to the project, or not for Production: connect it again, as in "The database, from the Vercel dashboard" |
| `build stopped: the template has no rows in …` | The merged change emptied the template; nothing was written. Revert it |
| `because:` and the word `quota` | Neon's free compute or transfer for the month is used up. The change is not at fault: do not revert it. Builds stop until the month turns, and the site keeps serving its pages. **Storage**, then **Usage**, shows it |
| `because:` and `password authentication failed`, `ENOTFOUND`, `ECONNREFUSED` or `ETIMEDOUT` | The build could not reach the database. The change is not at fault. If you changed anything in **Storage**, undo it or connect the database again, as in "The database, from the Vercel dashboard". Then **Redeploy** |
| `build stopped: Failed query:` and a migration's SQL, then `because:` and a Postgres error | A migration of the merged change failed, and none of its migrations was applied. The previous deployment keeps serving. Fix the migration in a new pull request; see "Undoing a change that carried a migration" |
| `because:` and `deadlock detected` | A migration of the merged change needed a table that a visitor's transaction, a checkout in flight, was holding, and the database stopped the build's side. None of its migrations was applied and the previous deployment keeps serving. The change is not at fault: **Redeploy** |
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

Plan PR 18 (photo uploads) carries `0009_uploads.sql`, which only adds the tables `uploads` and `upload_removals`, their keys and one trigger that notes the file of a removed row. It removes and rewrites nothing. An older build reads neither table and works on the migrated database; a revert cannot deploy, because it deletes the file; the undo is Instant Rollback or a fix forward. To stop uploads without undoing anything, set `UPLOADS` to `off` (see "Turning them off again").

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

## After plan PR 18 goes live

Merging it changes nothing a visitor can do. The code for a seller's own photographs is there and switched off: it turns on only when you connect a Blob store, below. Use a private tab on the phone.

- The deployment's build log says `migrations applied`.
- Tap "Người bán", then "Sản phẩm", "Thêm sản phẩm": under "Ảnh sản phẩm" there is "Chọn ảnh từ thư viện" and nothing about uploading.
- On a computer: `curl -s -o /dev/null -w '%{http_code}\n' -X POST https://cho-may.vercel.app/api/upload` prints `404`, and so does `curl -s -o /dev/null -w '%{http_code}\n' https://cho-may.vercel.app/api/media/00000000-0000-4000-8000-000000000000`. It is the POST that is not there: a GET of the upload address is answered 405 by Next.js itself, which does no harm and tells a stranger only that the address exists.
- Tap "Người bán", then "Làm lại từ đầu": the bar goes back to its three roles. This merge is the first to put the code for photographs beside the bar's; it is loaded only once uploads are on, and this tap shows the bar does not need it.
- The next day, **Settings**, **Cron Jobs**: the clean-up's run after the merge answered 200.

### Turning photo uploads on

**Uploads are on since 2026-12-27, and they were not turned on the way this section describes** (decision C13). The owner asked the coordinator to do it for him and approved a device login. The coordinator made the private Blob store (Singapore, connected to Production) with the Vercel CLI, added `BLOB_STORE_ID` for Production by hand, redeployed, ran the first real upload at 09:51 UTC, then logged out and removed the tools. What follows is what differs from the steps below, which stay as the way to do it from the dashboard.

- **`BLOB_READ_WRITE_TOKEN` is set for Production.** The CLI's connection added it: a long-lived read-write token, which design §6.5 wanted absent. The coordinator never read or printed it. Asked on 2026-12-27, the owner said "Giữ nguyên, không sao" (keep it, it is fine). So the checks "no `BLOB_READ_WRITE_TOKEN`" in step 6 here and in step 1 of "The first real run" no longer describe the live project.
- **Removing that variable later does not revoke the token.** The token is revoked in the store's own settings; the variable only hands it to the site.
- **Seen on that first run:** the upload answered 201 and the photograph was served as `/api/media/<id>`; in the session 200, `image/webp`, `private, no-cache`, `nosniff`, and 304 on a reload; 404 without the cookie and from another demo; the stored WebP held no EXIF; a text file named `.jpg` 415; no `Origin`, or a foreign one, 403; no session 401; the seventh upload 429.
- **Not verified on that run:** that the store's own file address is refused outside the site; the photograph in the form, in a browser; the buyer of the same demo; "Làm lại từ đầu"; the daily clean-up; and whether the site signs in to the store by OIDC or by that token. Of "The first real run" these are therefore still open: the photograph showing in the form (step 2), the buyer of the same demo (the end of step 4), the store's own address (step 5), and steps 8 and 9. Both lists are the coordinator's account of that run; it says nothing of steps 10 and 11, and no agent saw the run.

The steps, for a project that has no store yet. Yours alone, about five minutes, and it costs nothing on the Hobby plan. On the day, look once at `npmjs.com/package/@vercel/blob`: the site pins 3.0.1, which was six days old when it was reviewed; if a newer 3.0.x or a security advisory is there, tell the coordinator before you go on. Labels are as Vercel's documentation gave them on 2026-12-26 ([private storage](https://vercel.com/docs/vercel-blob/private-storage), [the SDK's getting started](https://vercel.com/docs/vercel-blob/using-blob-sdk)), not checked by clicking. If a screen differs, stop and ask rather than guess.

1. In the Vercel dashboard open the project `cho-may`, then the **Storage** tab.
2. **Create Storage**, choose **Blob**, **Continue**, and set the access to **Private**. Private cannot be changed later, and it is the point: a private file has no address that works for a stranger.
3. Name it, for example `cho-may-photos`. Choose the region **Singapore**, where the site runs; it cannot be changed later either.
4. Leave **Add a read-write token env var to this connection** unticked and **Custom Environment Variable Prefix** empty. The site signs in to the store with a short-lived token Vercel renews by itself, so there is no secret to keep.
5. **Create**. Vercel connects the store to the project, for Production and for Preview; Preview is not used here, since only `main` deploys.
6. Check: the project's **Settings**, **Environment Variables** now lists `BLOB_STORE_ID`, and no `BLOB_READ_WRITE_TOKEN`. `BLOB_STORE_ID` is the switch: the store's public name, not a secret. `BLOB_WEBHOOK_PUBLIC_KEY` is listed too; it is public and this site does not use it.
7. **Deployments**, the newest one, the **⋯** menu, **Redeploy**.
8. On the phone, in a private tab: "Người bán", "Sản phẩm", "Thêm sản phẩm". There is now "Tải ảnh của bạn lên". Choose a photograph: it appears beside the others within a few seconds, and the line under the button says "Đã tải ảnh lên và thêm vào sản phẩm."
9. On a computer, do step 8 again in a private window, right-click the photograph and copy its address. Then, in a terminal, `curl -s -o /dev/null -w '%{http_code}\n' <the address>` must print `404`: without your session nobody is sent it. Another browser shows the same. If it prints `200`, turn uploads off at once (below) and tell the coordinator.

The first run against a real store was the coordinator's, on 2026-12-27 (above). If the line under the button says "Chưa tải được ảnh lên", open the function's log in **Logs**: a line starting `upload: the photo store could not` names what failed, by its kind alone. `BlobError, no credentials` means the store is not connected for Production; `BlobError 401` or `403` that it refused the site's sign-in; `TimeoutError` that it did not answer within 8 seconds, after which the site gives up, gives the visitor's place back and counts nothing. Turn uploads off and pass the line on.

### The first real run, step by step

The reviewer's list for the day the store is connected. It takes a phone, a computer with `curl`, and about fifteen minutes. Stop at the first step that does not hold, turn uploads off, and tell the coordinator which.

1. Production lists `BLOB_STORE_ID` and no `BLOB_READ_WRITE_TOKEN`; redeploy.
2. Upload one photograph from the phone: it shows within seconds; the function's log has no `upload:` line; note the function's duration and memory.
3. Its address is `/api/media/<id>` on the site's own name; the page's source and the browser's network panel hold no `blob.vercel-storage.com`.
4. In the session: 200, `image/webp`, `private, no-cache`, `nosniff`; a reload is 304. With `curl`, and in another browser with its own demo: 404. As "Người mua" in the same demo: 200.
5. One look at the store's file browser: one file, `<id>/<id>.webp`, under 500 kB. Its own address, opened in a private window, is refused.
6. The downloaded file holds no EXIF and is at most 1.200 px wide.
7. A text file named `.jpg` is refused in words; `curl -X POST` with no `Origin` is 403; the seventh upload is 429.
8. Send a file damaged inside (it is refused, and the count under the button does not fall), then "Làm lại từ đầu": the old address is 404 at once. The files themselves leave with the next daily clean-up, not at the tap, so that the tap never waits for the store.
9. The next daily clean-up answers 200 with `files` and `orphans`, and no `clean-up failed` line; after it the store's file browser is empty.
10. `UPLOADS=off` and a redeploy: POST is 404, the form shows the library only, a stored photograph is still served to its demo.
11. A day later, in **Observability**, **Blob**: advanced operations are about the uploads plus one listing; simple operations no more than the fetches.

### Turning them off again

- **The gentle way.** **Settings**, **Environment Variables**, add `UPLOADS` with the value `off` (capitals or a stray space do not matter) for **Production**, **Save**, then **Redeploy**. The form shows only the library again and the upload address answers 404. Photographs already uploaded are still shown to the visitors who uploaded them, and still removed with their demos. Remove the variable and redeploy to turn uploads on again.
- **For good.** Do the gentle way first. Deleting the store, in its own settings, then deletes every photograph in it; nothing else on the site needs the store. The label of that button was not read in the documentation.

### What it costs, and how the site stays inside

Nothing. The Hobby plan includes, each month, 1 GB stored, 2.000 advanced operations (an upload, a listing), 10.000 simple operations (a read that misses the cache) and 10 GB sent ([Blob pricing](https://vercel.com/docs/vercel-blob/usage-and-pricing), read 2026-12-26). Past a limit nothing is charged: Vercel emails you as a limit comes near, and past it Blob stops for 30 days. An upload then says it could not be stored and photographs already uploaded stop showing, so set `UPLOADS` to `off` for that month: the form then offers only the library.

- **Uploads**: 6 for one demo, 50 photographs stored a day for everyone, so at most 1.500 a month. A file that is refused, or that the store did not take, is not counted in the fifty, so nobody can use the day up with files that fail; one demo may try 30 times an hour. Creating the store is one operation, and the daily clean-up lists the store once a day, three pages at most: 90 more.
- **Looking at the files in the dashboard counts too**: every refresh of the store's file browser is one advanced operation. About 400 a month are spare.
- **Reads**: a browser that already holds a photograph is answered without the store. At most 60 fetches an hour for one demo and 300 a day for everyone, so at most 9.000 a month, under the 10.000 even if none came from Vercel's cache.
- **Size**: a photograph is stored as one WebP of at most 1.200 px and 500 kB, and removed with its demo within about two days. 300 fetches a day of the largest are 4,5 GB a month.
- **The function**: an upload is at most 3 MiB, under the 4,5 MB a Vercel function accepts ([limits](https://vercel.com/docs/functions/limitations#request-body-size), read 2026-12-26); it may run 30 seconds, decodes for at most 5 and waits for the store at most 8. The site asks the store again twice after a failure, not the ten times the SDK would; `VERCEL_BLOB_RETRIES` changes that number if you ever need to.
- **The decoder**: what bounds its work is the tries of each demo, 30 an hour, counted before a byte of the file is read (decision B98), not the fifty a day. One address holds five demos and may open five more within the hour, so one address can ask for 150 to 300 decodes an hour, each of a file of at most 3 MiB and 2.400 px a side, stopped after 5 seconds. What one decode costs in function time on Vercel has not been measured. Page views, which no limit counts, cost more (decision C9).
- In the monthly look: **Observability**, then **Blob**, shows the store's usage.

## After plan PR 19 goes live

From this merge the seller of a demo moves its orders and its buyers rate what was delivered; other accounts of the same demo read the ratings. Nothing typed leaves the demo it was typed in. Use a private tab on the phone.

- The deployment's build log says `migrations applied` and a `template written:` line that ends `checkouts 29, orders 29, order_items 49, order_events 105, reviews 43`.
- Tap "Người bán", then "Đơn hàng": eleven orders, two of them "Chờ xác nhận". Open the first, press "Xác nhận đơn", then "Đánh dấu đã gửi hàng", then "Đánh dấu đã giao". Open another waiting order, press "Hủy đơn này", write a reason, confirm.
- Tap "Người mua", then your name, then the orders: seven orders of the demo's history. Open the one from "Vườn Cao Nguyên": one line is rated, one offers "Viết đánh giá". Rate it; the stars take the form's place. The product's page shows five ratings and yours first.
- Without any demo (a new private tab, no tap): a product page such as `/vi/p/non-la-co-dan-tay` shows "Đánh giá" with five ratings. Vercel's **Observability** should show no database time for that request; no agent can look.
- **Demos that were open before the deploy** keep their own orders and get none of the history. Their products show no stars and no "Đã bán" until they end, within 24 hours: the migration set those figures to nothing because no row stood behind them (decision B108). A demo made in the minute or two while the deploy was building shows stars in its lists and none on its product pages; that is expected too. If a demo made after the deploy shows a product page whose count differs from its list, tell the coordinator.
- **What one demo can hold now** (decision B107): 6 checkouts in its life, where it was 20, and 30 ratings. A demo open at the deploy with six or more checkouts is told it is spent. A new demo is 383 rows and about 137 kB; the worst case measured 223 to 284 MB for 400 demos on the build host. The next day, read the storage figure in **Storage**, then **Usage**.
- **Undoing it.** The merge carries migration `0010_reviews.sql` (one table, one type, one check, three figures set to 0, one function replaced; nothing dropped). A plain revert cannot deploy, as "Undoing a change that carried a migration" says: roll back with Instant Rollback, or fix forward. The older build runs on the migrated database: it does not read the new table, and it copies a new demo without the history. A demo that this deployment made before the rollback holds the 29 seeded checkouts, which the older build counts against its bound of 20: it is told it is spent at its first checkout, until it ends or its visitor presses "Làm lại từ đầu".

## After plan PR 20 goes live

From this merge the admin of a demo sees its accounts, suspends and reactivates them, and reads the audit log. An admin acts only inside their own demo: nothing here reaches the public site or another visitor. Use a private tab on the phone.

- The deployment's build log says `migrations applied` and a `template written:` line that ends `reviews 43, audit_log 4`.
- Without any demo (a new private tab, no tap): `/vi/admin`, `/vi/admin/users` and `/vi/admin/audit` show "Không tìm thấy trang này", as `/vi/khong-co` does. The same after a tap on "Người mua" or "Người bán".
- Tap "Quản trị", then your name in the header: the admin area, with eight accounts and four lines in the log. Open "Người dùng", press "Khóa tài khoản" beside "Người mua thử", write a reason, confirm: the row says "Đã khóa". Tap "Người mua" in the bar: it is refused, in words that say why. Open "Nhật ký": your line is first, with the reason. Back in "Người dùng", press "Mở khóa"; the tap on "Người mua" works again.
- **Demos that were open before the deploy** have no line in the log until their admin acts; the log and the admin home say so (decision B116). They end within 24 hours.
- **What one demo can hold now** (decision B114): 60 admin actions in its life and 30 a minute. The 61st is refused with words that name "Làm lại từ đầu".
- **Undoing it.** The merge carries migration `0011_admin.sql` (one table, two types, one trigger and its function, one function replaced; nothing dropped and no row changed). A plain revert cannot deploy, as "Undoing a change that carried a migration" says: roll back with Instant Rollback, or fix forward. The older build runs on the migrated database: it does not read the new table, and it copies a new demo without the log. An account that was suspended stays suspended in a demo that is alive, and the older build has no page to reactivate it from: a tap on its role answers "try again", and the way back is "Làm lại từ đầu".

## After plan PR 21 goes live, part one

From this merge the admin of a demo approves, rejects and takes down products, approves, rejects, suspends and reopens shops, and hides ratings. An admin acts only inside their own demo: nothing here reaches the public site or another visitor. Use a private tab on the phone.

- The deployment's build log says `migrations applied` and a `template written:` line with `products 51, product_images 51`.
- Without any demo (a new private tab, no tap): `/vi/admin/moderation`, `/vi/admin/moderation/product?slug=non-la-co-dan-tay` and `/vi/admin/shops` show "Không tìm thấy trang này". The same after a tap on "Người mua" or "Người bán".
- Tap "Quản trị", then your name in the header: "Việc chờ bạn" shows three products that wait. Open "Kiểm duyệt", then the first product: its photograph, words and price, with "Duyệt cho bán" and a field for a reason to reject it. Approve it: the line at the top says so, and the product is in its category for the buyer.
- Tap "Người bán", add a product; tap "Quản trị": it waits in the queue. Reject it with a reason; as the seller, "Sản phẩm" shows the reason.
- In "Gian hàng", press "Tạm khóa" beside a shop and give a reason: its page and its products are gone for the buyer at once, and "Mở cửa lại" brings them back.
- In "Kiểm duyệt", "Đánh giá": hide one with a reason; the product's page shows one rating fewer and its stars are worked out again.
- **Demos that were open before the deploy** have no product that waits until their seller adds one; the queue says so (decision B126). They end within 24 hours.
- **What one demo can hold now** (decisions B124 and B130): 12 checkouts in its life, where it was 6; 8 different products in a cart; and 8 shops, the six it starts with and two more, where it was 12. A demo open at the deploy that was told it is spent at six can order again. The worst case, with every bound reached at once in 400 demos alive and 120 ended and not yet removed, and with the database reclaiming nothing all day: 848 MB, of a million bytes each, as GitHub Actions measures it on every run; as the database really runs, about 570 MB. The limit is Neon's 1 GB of storage for a Free project (https://neon.com/docs/introduction/plans, read 2026-12-27): past it writes that need space fail, nothing is deleted and nothing is charged. The test stops a pull request at 900 MB. Look at the database's storage figure the day after, as every month.
- **What a page view costs now** (decision B125): a catalogue page of a visitor with a demo takes about 13,5 kB from the database, where it took 35,5 kB.
- **Undoing it.** The merge carries migration `0012_moderation.sql` (eleven values added to two types and one check; nothing dropped and no row changed). A plain revert cannot deploy, as "Undoing a change that carried a migration" says: roll back with Instant Rollback, or fix forward. The older build runs on the migrated database, with two things to know. It counts every checkout of a demo against 6, so a demo that has placed more is spent at once. It has no page to moderate from: a shop that is suspended, a product that was taken down and a rating that is hidden stay so in demos that are alive, with no way back but "Làm lại từ đầu"; and its log shows the lines of those changes without the name of what was done.

## After plan PR 21 goes live, part two

From this merge the admin of a demo adds, renames, reorders and deletes categories, makes discount codes and switches them off, and sees every order of the demo and cancels one that is not yet delivered. An admin acts only inside their own demo: nothing here reaches the public site or another visitor. Use a private tab on the phone.

- The deployment's build log says `migrations applied`.
- Without any demo (a new private tab, no tap): `/vi/admin/categories`, `/vi/admin/vouchers` and `/vi/admin/orders` show "Không tìm thấy trang này". The same after a tap on "Người mua" or "Người bán".
- Tap "Quản trị", then your name in the header, then "Danh mục": eight categories. Type a name under "Danh mục mới" and press "Thêm danh mục": it is the last of the list, and its name there opens its own page in the market. It is not in the row of categories on the home page, which shows only the eight that have a photograph. "Lên" moves it one place; move one of the eight and the home page of the same tab follows. A category that holds products has no "Xóa".
- "Mã giảm giá": five codes. Under "Tạo mã mới" type a code and a percentage and press "Tạo mã". Tap "Người mua", add a product, go to the checkout and type the code: the discount is taken off. As "Quản trị" again, press "Tắt mã" beside it: at the next checkout the code is refused with "Mã này đã ngừng dùng."
- "Đơn hàng": the 29 orders of the demo's history, and any you placed. Press "Hủy đơn" beside one that waits, write a reason, confirm: the row says "Đã hủy" with the reason. As "Người mua", an order of yours that an admin cancelled shows the reason, and the refund if the wallet paid.
- **What one demo can hold now** (decision B139): what it held since part one, 12 checkouts in its life and 60 admin actions, and now 20 categories and 20 codes. Nothing changes for a demo that is open at the deploy. **Storage**, which replaces the figure of part one above: the table of demos never holds more than the 400 that may be alive, because an ended demo is removed in the same transaction that makes the next one. With every bound reached at once in all 400, the heaviest way found, and the database reclaiming nothing of what they wrote, the tables measure 757 MB of a million bytes, as GitHub Actions measures it on every run, against Neon's 1 GB for a Free project (https://neon.com/docs/introduction/plans, read 2026-12-27); the test stops a pull request at 900 MB. **Two things that figure does not count**, and only the database's own reclaiming holds them: the space of demos that have been removed, until it is reclaimed, and what a seller's edits and changes to a cart leave behind, which are bounded by the minute and not for a demo's life. Look at the database's storage figure the day after, as every month.
- **Undoing it.** The merge carries migration `0013_categories_vouchers_orders.sql` (ten values added to two types; nothing dropped and no row changed). A plain revert cannot deploy, as "Undoing a change that carried a migration" says: roll back with Instant Rollback, or fix forward. The older build runs on the migrated database, with two things to know. It has no page for categories, codes or every order: a category or a code a demo's admin made stays and works, a code that was switched off stays off and an order an admin cancelled stays cancelled, in demos that are alive, with no way back but "Làm lại từ đầu". And its log shows the lines of those changes without the name of what was done.

## The launch

The merge of plan PR 22 is the launch. It waits for your word, "ra mắt" (decision O6). From that merge on search engines may list the site and the footer carries your name.

### The address

The site has one public address in the code: `siteAddress` in `src/site.ts`, set to `https://chomay.kanenguyen.com`. The canonical address of every public page, the sitemap, `robots.txt` and the card a shared link shows are made from it. Nothing else reads it: no link and no redirect of the site names it. So:

- **`https://cho-may.vercel.app` keeps answering**, before and after. Nothing sends a visitor from it to the new name.
- **Before the DNS record exists** the site works on `cho-may.vercel.app` exactly as today. Only the search listing waits: the sitemap and the canonical addresses name `chomay.kanenguyen.com`, which a search engine cannot fetch until the name resolves. Nothing breaks, so the record can come before or after the merge; before is better, because the README's live link is that name.
- **A demo belongs to the name it was started under.** The session cookie is kept for one host only, so a visitor who opens the other name starts a new demo there.
- **To change the address later**: one line in `src/site.ts`, by a pull request. `src/site.test.ts` fails until the README's live link says the same.

### Your two steps for the subdomain

Labels are as [Vercel's documentation](https://vercel.com/docs/domains/working-with-domains/add-a-domain) gave them on 2026-12-27 (its page was last changed on 2026-12-01), not checked by clicking. If a screen differs, stop and ask rather than guess.

1. **In Vercel**: the project `cho-may`, **Settings**, **Domains**, **Add Existing**. Type `chomay.kanenguyen.com` and confirm. The page then shows one DNS record for it: type **CNAME**, name `chomay`, and a value that is your project's own (Vercel gives each project its own). Copy that value from the page; it is written nowhere in this repository.
2. **At the registrar of `kanenguyen.com`** (where its DNS records are kept): add that one record, type CNAME, name `chomay`, value as copied. If Vercel also asks for a **TXT** record, it is because the domain is already used in another Vercel account or team: add it the same way. **The record must point straight at Vercel**: "DNS only", not through a registrar's or another company's proxy or CDN. A second cache in front of the site is the one thing that could keep a visitor's page.

Then, on the same **Domains** page, wait until the domain shows as valid; Vercel issues the certificate by itself. Leave **Redirect to** empty for both names: a redirect from `cho-may.vercel.app` to a name that does not resolve yet would take the site away.

### Checks, once the name resolves and the merge is live

On a computer, in a private tab or with `curl`:

- `https://chomay.kanenguyen.com` shows the home page; `https://cho-may.vercel.app` still does, with no redirect between them.
- `curl -sI https://chomay.kanenguyen.com/vi | grep -i x-robots-tag` prints nothing.
- `curl -sI https://chomay.kanenguyen.com/vi | grep -iE '^(server|via|cf-)'` names Vercel alone: no second CDN stands in front.
- `https://chomay.kanenguyen.com/robots.txt` says `Allow: /`, `Disallow: /api/`, `Disallow: /healthz` and names `https://chomay.kanenguyen.com/sitemap.xml`.
- `curl -s https://chomay.kanenguyen.com/sitemap.xml | grep -c '<loc>'` prints 128, and no line holds `cart`, `checkout`, `orders`, `seller`, `admin` or `search`.
- The source of `/vi/p/non-la-co-dan-tay` holds `<link rel="canonical" href="https://chomay.kanenguyen.com/vi/p/non-la-co-dan-tay"/>`; the source of `/vi/cart` holds `noindex` and no canonical.
- The footer of any page says "Xây dựng bởi Kane Nguyen", linked to `kanenguyen.com`, and "Mã nguồn trên GitHub", linked to the repository.
- Optional, yours to choose: adding the site to a search engine's webmaster tool and handing it the sitemap makes the listing come sooner. Nothing in the code needs it.

### Undoing it

Revert the pull request: the `noindex` header comes back with the next deploy and search engines drop the pages over the following weeks. The domain in Vercel and the DNS record can stay; they cost nothing.

## The daily clean-up

From plan PR 10. `vercel.json` asks Vercel to call `/api/cron/cleanup` once a day at 20:00 UTC, 03:00 in Vietnam; on the Hobby plan the call comes some time within that hour. The route removes the sandboxes that have expired, with everything in them, and the counters of windows long over. It never touches the template or a sandbox that is still alive. From plan PR 18 it then removes, from the photo store, the files of the photographs that sandboxes which ended or were started over had held, and any file older than an hour that no row holds; with no store connected it skips that. It is the only place files are removed: "Làm lại từ đầu" makes a photograph unreachable at once and leaves its file to this run.

- Vercel sends `Authorization: Bearer` with the value of `CRON_SECRET`. Anyone else gets 401 and nothing else, and the database is not asked.
- Where to look, as Vercel's documentation gives it, not checked by clicking: the project's **Settings**, then **Cron Jobs**, lists the job and its last runs.
- If its runs show 500 and the log says `clean-up failed: the photo store could not`, the store did not answer. Nothing is lost: the files stay noted in the database and the next run removes them.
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
