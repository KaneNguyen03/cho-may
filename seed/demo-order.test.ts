import { randomUUID } from 'node:crypto'
import { sql } from 'drizzle-orm'
import { expect, test, vi } from 'vitest'
import { addToCart } from '../src/server/data/cart'
import { placeOrder, readCheckout } from '../src/server/data/checkout'
import { readOrders } from '../src/server/data/orders'
import { enterAs, readVisitor } from '../src/server/data/users'
import { readWallet } from '../src/server/data/wallet'
import { migratedDatabase, noDatabase } from '../src/server/db/testing'
import { writeTemplate } from './run.mjs'
import { template } from './template.mjs'

const cart = { 'non-la-co-dan-tay': 2, 'coc-su-soc-vang-300-ml': 1, 'ot-chi-thien-tuoi-300-g': 3 }
const onThisMachine = (url: string | undefined) => ['localhost', '127.0.0.1', '[::1]'].includes(new URL(url ?? '').hostname)
const dong = (amount: number) => `${amount.toLocaleString('vi-VN')} ₫`.padStart(12)
const say = (lines: string[]) => console.log(lines.join('\n'))

test('orders only in a database on this machine, never in one on another host', () => {
  expect(['postgres://u:p@127.0.0.1:54329/chomay', 'postgres://u:p@localhost/chomay', 'postgres://u:p@[::1]/chomay'].map(onThisMachine)).toEqual([true, true, true])
  expect(['postgres://u:p@db.example.com/chomay', 'postgres://u:p@127.0.0.1.example.com/chomay', 'postgres://u:p@10.0.0.5/chomay'].map(onThisMachine)).toEqual([false, false, false])
})

test.skipIf(noDatabase)('the demo buyer orders a cart of two shops and pays from the demo wallet: the orders, the stock before and after, the ledger', { timeout: 60_000 }, async () => {
  if (!onThisMachine(process.env.DATABASE_URL)) throw new Error('this script orders only in a database on this machine: DATABASE_URL names another host')
  vi.stubEnv('IP_HASH_SECRET', 'a-secret-for-tests-only-0123456789')
  const database = await migratedDatabase()
  try {
    await writeTemplate(database.url)
    const { session } = await enterAs(undefined, 'buyer', '203.0.113.7', database.db)
    const buyer = session && (await readVisitor(session.tokenHash, database.db))?.actor
    if (!buyer) throw new Error('the demo buyer could not enter')
    const stock = async () => {
      const held = await database.db.execute<{ slug: string; stock: number }>(sql`select slug, stock from products where sandbox_id = ${buyer.sandboxId} and slug in ${Object.keys(cart)} order by slug`)
      return Object.fromEntries(held.rows.map((row) => [row.slug, row.stock]))
    }
    for (const [product, quantity] of Object.entries(cart)) expect(await addToCart(buyer, { product, quantity }, database.db)).toEqual({ quantity })
    const [before, shown] = [await stock(), await readCheckout(buyer, {}, database.db)]
    const address = template.addresses.find((saved) => saved.user_id === buyer.userId)
    const { checkout, refused } = await placeOrder(buyer, { key: randomUUID(), payment: 'wallet', address: { recipient: address?.recipient, phone: address?.phone, line: address?.line, province: address?.province } }, database.db)
    expect(refused).toBeUndefined()
    const [{ orders }, after, wallet] = [await readOrders(buyer, { checkout: checkout?.id }, database.db), await stock(), await readWallet(buyer, database.db)]
    say([
      `demo order: the demo buyer of a new sandbox pays ${dong(checkout?.totalVnd ?? 0).trim()} from the demo wallet`,
      ...orders.flatMap((order) => [
        `order  ${order.shopName} · ${order.status} · ${order.paymentStatus} · to ${order.recipient}, ${order.addressLine}, ${order.province}`,
        ...order.items.map((item) => `       ${item.quantity} × ${dong(item.unitPriceVnd)} = ${dong(item.lineTotalVnd)}  ${item.title}`),
        `       items ${dong(order.subtotalVnd)}  discount ${dong(order.discountVnd)}  shipping ${dong(order.shippingVnd)}  total ${dong(order.totalVnd)}`,
      ]),
      ...Object.keys(cart).toSorted().map((slug) => `stock  ${String(before[slug]).padStart(3)} → ${String(after[slug]).padStart(3)}  ${slug}`),
      ...wallet.entries.toReversed().map((entry) => `wallet ${dong(entry.amountVnd)}  ${entry.reason}`),
      `wallet ${dong(wallet.balanceVnd ?? 0)}  balance`,
    ])
    expect(orders.map((order) => [order.shop, order.totalVnd])).toEqual([['may-tre-la', 259_000], ['vuon-cao-nguyen', 72_000]])
    expect(orders.map((order) => order.totalVnd)).toEqual(shown.shops.map((shop) => shop.totalVnd))
    expect(Object.keys(cart).map((slug) => before[slug] - after[slug])).toEqual(Object.values(cart))
    expect(wallet.entries.map((entry) => entry.amountVnd)).toEqual([-331_000, 2_000_000])
    expect(wallet.balanceVnd).toBe(1_669_000)
  } finally {
    vi.unstubAllEnvs()
    await database.close()
  }
})
