# Chợ Mây

**A full marketplace you can try in one tap: buyer, seller and admin, each in a private copy of the market that is yours for 24 hours.**

Live: **[chomay.kanenguyen.com](https://chomay.kanenguyen.com)** · Built by [Kane Nguyen](https://kanenguyen.com) · Next.js 16, Postgres 18, free tiers only

<p>
  <img src="docs/shots/home-phone-390x844.png" width="195" alt="The home page on a phone: the three demo roles, the categories and the hero">
  <img src="docs/shots/product-phone-390x844.png" width="195" alt="A product page on a phone: a hand-woven palm-leaf hat, rated 4,8">
  <img src="docs/shots/checkout-with-a-code-phone-390x844.png" width="195" alt="The checkout on a phone with the code MAY10 applied across two shops">
  <img src="docs/shots/admin-moderation-queue-phone-390x844.png" width="195" alt="The admin's moderation queue on a phone: three products waiting for approval">
</p>

Chợ Mây ("cloud market") is an original Vietnamese marketplace built as a portfolio piece: its own name, look and photographs, nothing copied from a real one. Money is simulated; nothing is sold.

## Try each role in one tap

Open the [live site](https://chomay.kanenguyen.com), on a phone if you can. The green bar at the top has three buttons. One tap and you are in: no sign-up, no email. English is the link beside the wordmark.

| Tap | Then try |
|---|---|
| **Người mua** (Buyer) | Add a hat and a coffee filter, check out with the code `MAY10`, pay from the demo wallet, cancel one order, rate one that was delivered. |
| **Người bán** (Seller) | Edit the shop, list a product with a photograph of your own, confirm and ship an order. |
| **Quản trị** (Admin) | Approve the product you just listed, make a discount code, suspend a user, read the audit log. |

The first tap makes **your own market**: a copy of 48 products, 6 shops and a history of 29 orders that nobody else can see or change, deleted after 24 hours. The three roles act in the same copy, so the whole loop works: the seller lists, the admin approves, the buyer buys with the admin's code, the seller ships, the buyer rates.

## How it is built

```mermaid
flowchart LR
  visitor([Browser])
  subgraph app [Next.js on Vercel]
    shell[Prerendered pages<br/>of the template market]
    live[Server Components<br/>and Server Actions]
    data[Data layer<br/>schema · role · ownership · limit · sandbox]
    rules[Pure rules<br/>prices · codes · order states]
  end
  db[(Postgres on Neon<br/>one template, one sandbox for each visitor)]
  blob[(Private photo store)]

  visitor -- no session: no database --> shell
  visitor -- with a session --> live
  live --> data
  data --> rules
  data --> db
  live --> blob
  shell -. written at build time .-> db
```

- **A visitor without a session costs the database nothing.** The market they see is prerendered from one template; the database can sleep.
- **Every change goes through one layer** that checks what it was handed, who is asking and the rate limit, and writes only a row that is theirs, in their own sandbox. Pages never touch the database.
- **A checkout is one transaction**: stock, wallet, discount code and the orders for each shop change together or not at all.
- **An uploaded photograph is never stored as sent**: it is checked by its bytes, re-encoded, and served only to its own sandbox.

More in [docs/architecture.md](docs/architecture.md) and [docs/security.md](docs/security.md).

## How quality is held

Agents wrote this code, and agents reviewed it, under rules the owner set. That is said here plainly because it is the point of the project: what makes such work trustworthy is the harness around it, and the harness is in this repository.

- **Three hands for a pull request.** One agent builds it; a second, in a fresh clone, repeats its checks and tries to break it, and gives one verdict; a coordinating agent merges the commit that was reviewed. **A session that works inside the repository cannot merge, deploy or read a secret**: a guard refuses it whatever the prompt says. The coordinating agent works outside the repository and that guard does not hold it: it merges, and twice, at the owner's request and under the owner's own login, it acted on the hosting (the first deploy, with two secrets set unseen, and the photo store), then logged out. Both are recorded in [the decisions](docs/decisions.md) as D6 and C13.
- **Gates.** Twenty checks run on every pull request: lint, types, unit, database and end-to-end tests at two screen sizes with an accessibility scan, the build, an audit of dependencies, the planted defects, and ten guards (scope, secrets, comments, migrations, image budget and more) with the check that lists them. **Branch protection on `main` requires eight of them before a merge**: `lint`, `typecheck`, `unit`, `build`, `audit`, `guards` (which needs all ten guards), `planted-defects` and `e2e`. The database tests, `integration`, run every time and are not on that list: a red run there is seen by the builder and the reviewer, not refused by GitHub.
- **Planted defects.** Each case is a small patch that breaks one rule, with the test that must then fail. CI applies every one on every pull request and fails if a broken rule goes unnoticed.
- **Golden sets.** Carts with their exact totals, search queries with the products that must come first, and hostile files an upload must refuse.
- **An authorisation matrix.** Every function that reads or changes private data is called as seven different callers; a new function that is not in the table fails the build.
- **Kept logs.** The log of every CI run and every live run is kept on the [`qa-logs`](https://github.com/KaneNguyen03/cho-may/tree/qa-logs) branch.

**What a human did:** the owner chose the product, the stack and the look, wrote the rules, approved the design and the plan, answered every decision the plan left to him, asked for and approved each step on the hosting, and decided when to launch. **What no human did:** review the code line by line.

**Where the reviews are.** Of the 27 pull requests merged before this one, 21 carry their independent reviewer's verdict as a comment, each with what it could not verify. Six do not: #1 and #2 are the mock-ups and the design with its plan, which the owner approved himself; #3 and #4 were reviewed by an independent reviewer whose verdicts went to the coordinator and were not posted; #18 and #19, the plan's entry for the coverage check and that check, were read and merged by the coordinator alone.

## Measured, with where each number comes from

Each number names where it was measured, and the one that is partly an estimate says so. The CI figures are from the run at commit `7820d7f`, whose logs are kept on `qa-logs` under `pr-29/`.

| Number | What | Where it was measured |
|---|---|---|
| 2,720 | automated tests in 120 files: pure rules, components, and the data layer on a real Postgres. 2,709 passed there and 11 were skipped | CI, the `integration` check |
| 100 % | line coverage of the pure rules, `src/domain`; CI fails under 95 % | CI, the `unit` check |
| 135 | end-to-end tests in a real browser, at 390 × 844 and 1440 × 900, with an accessibility scan | CI, the `e2e` check |
| 141 | planted defects, each caught by the test it names | CI, the `planted-defects` check |
| 53 · 32 · 38 | golden carts with exact totals · golden searches · hostile upload files | `evals/golden/` |
| 53 × 7 | data functions, each called as seven callers, in the authorisation matrix | `src/server/data/authz.matrix.test.ts` |
| 29 | other pull requests: 27 merged, 2 replaced by a later one. Each was built by an agent; 21 of the merged carry an independent reviewer's verdict (see "Where the reviews are") | GitHub, read 2026-12-28 |
| 0 | database queries for a page view by a visitor without a demo: the built home page answers with the database out of reach | CI, the `build` check |
| about 13.5 kB | sent by the database for one catalogue page view by a visitor with a demo: 12.3 kB measured for the catalogue read, and about 1 kB more for who the visitor is and their cart | a counting proxy in front of Postgres on the build host, 2026-12-27 ([decision B125](docs/decisions.md)) |
| 142 kB | storage for one new demo: 393 rows | CI, the `integration` check, the line `sandbox cost` |
| 1.9 MB | storage for one demo at every bound at once; 400 of them, the most that can be alive, are 754 MB of the free gigabyte | CI, the `integration` check, the line `sandbox at its bound` |
| 18 to 29 ms | median time to make a demo, against a Postgres on the same machine; it moves from run to run (18 ms at `7820d7f`, 20 ms at `88132e2`, 29 ms at `b88afea`) | CI, the `integration` check, the line `sandbox cost` |

Not measured: anything on the live host. How long a page takes there, what the live database stores, and how the site behaves on a real phone are checked by hand and not claimed here.

## Run it

Needs Node 26 (`.nvmrc`) and Docker for a local Postgres.

```sh
npm ci
npm run db:reset
env $(cat .env.example) npm run build
env $(cat .env.example) npm start
```

Then open `http://localhost:3000`. `npm test` runs the tests that need no database, `npm run test:db` all of them, `npm run e2e` the browser tests, `npm run planted` the planted defects.

## Documents

Everything is in [`docs/`](docs/README.md): the [design](docs/design.md), the [plan](docs/plan.md) of 23 pull requests, every [decision](docs/decisions.md) and who made it, the [architecture as built](docs/architecture.md), the [security walk](docs/security.md), the [quality harness](docs/quality/README.md) and the owner's [runbook](docs/runbook.md).

## Tiếng Việt

Chợ Mây là một sàn thương mại điện tử mẫu, làm để giới thiệu năng lực: tên, giao diện và ảnh đều là của riêng nó, tiền là tiền giả lập, không bán gì thật.

- **Dùng thử:** mở [chomay.kanenguyen.com](https://chomay.kanenguyen.com), bấm **Người mua**, **Người bán** hoặc **Quản trị** ở thanh xanh trên cùng. Không cần đăng ký. Bạn có một phiên chợ riêng trong 24 giờ, không ai khác nhìn thấy.
- **Có gì:** mua hàng với mã giảm giá và ví demo, hủy đơn, đánh giá; mở gian hàng, đăng sản phẩm kèm ảnh của bạn, xử lý đơn; duyệt sản phẩm, khóa tài khoản, tạo mã, xem nhật ký quản trị.
- **Làm thế nào:** Next.js và Postgres, chỉ dùng gói miễn phí. Mã do các tác tử AI viết và soát chéo theo quy tắc của chủ dự án; chất lượng được giữ bằng kiểm thử, lỗi cài sẵn, bộ dữ liệu chuẩn và nhật ký được lưu lại. Chi tiết ở phần tiếng Anh phía trên.

## Licence

The code is under the [MIT licence](LICENSE). Photographs and fonts keep their own licences, listed in [docs/credits.md](docs/credits.md).
