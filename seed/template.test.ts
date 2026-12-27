import { existsSync } from 'node:fs'
import { expect, test } from 'vitest'
import golden from '../evals/golden/pricing.json'
import { leftToRate } from './orders.mjs'
import { photos } from './photos.mjs'
import { products } from './products.mjs'
import { lineTotal, priceCheckout, unitPrice } from '../src/domain/pricing'
import { canTransition } from '../src/domain/states'
import { tidyText } from '../src/domain/text'
import { addressOf } from '../src/server/data/address'
import { template, templateId, templateOf, walletVnd } from './template.mjs'

const ids = (rows: { id: string }[]) => new Set(rows.map((row) => row.id))

test('holds 8 categories, 6 shops, 48 products on sale, three more that wait for an admin, and one sandbox, the template', () => {
  expect(template.categories).toHaveLength(8)
  expect(template.shops).toHaveLength(6)
  expect(Object.fromEntries(Map.groupBy(template.products, (product) => product.status).entries().map(([status, held]) => [status, held.length]))).toEqual({ active: 48, pending: 3 })
  expect(template.sandboxes).toEqual([expect.objectContaining({ id: templateId, is_template: true, expires_at: null })])
})

test('holds the three demo accounts, one for each role, and none of them has a password', () => {
  const demo = template.users.filter((user) => user.is_demo)
  expect(demo.map((user) => user.role).sort()).toEqual(['admin', 'buyer', 'seller'])
  expect(template.users.every((user) => !('password_hash' in user))).toBe(true)
})

test('gives every row its own id, and every shop its own owner', () => {
  for (const rows of Object.values(template)) expect(ids(rows).size).toBe(rows.length)
  expect(new Set(template.shops.map((shop) => shop.owner_id)).size).toBe(template.shops.length)
})

test('takes the id of a product and of its photograph from the data, not from its place in the list', () => {
  const moved = templateOf(products.toReversed())
  const slugs = (rows: typeof template.products) => new Map(rows.map((row) => [row.id, row.slug]))
  const photographs = (rows: typeof template.product_images) => new Map(rows.map((row) => [row.id, `${row.product_id} ${row.path}`]))
  expect(slugs(moved.products)).toEqual(slugs(template.products))
  expect(photographs(moved.product_images)).toEqual(photographs(template.product_images))
  expect(moved.products[0].slug).not.toBe(template.products[0].slug)
})

test('puts every product in a shop and a category of the template, and uses every category', () => {
  const shops = ids(template.shops)
  const categories = ids(template.categories)
  for (const product of template.products) {
    expect(shops.has(product.shop_id ?? ''), product.slug).toBe(true)
    expect(categories.has(product.category_id ?? ''), product.slug).toBe(true)
  }
  expect(new Set(template.products.map((product) => product.category_id))).toEqual(categories)
})

test('gives every product on sale a photograph of its own, cut to both sizes and credited, and every product that waits one of those', () => {
  expect(new Set(template.product_images.map((image) => image.product_id))).toEqual(ids(template.products))
  for (const image of template.product_images)
    for (const side of [400, 800])
      expect(existsSync(new URL(`../public/catalog/${image.path}-${side}.webp`, import.meta.url)), image.path).toBe(true)
  const onSale = ids(template.products.filter((product) => product.status === 'active'))
  expect(template.product_images.filter((image) => onSale.has(image.product_id)).map((image) => image.path).sort()).toEqual(photos.map((credit) => credit.photo).sort())
  expect(new Set(template.product_images.map((image) => image.path)).size).toBe(48)
})

test('puts every shop and every category on at least four products', () => {
  for (const key of ['shop_id', 'category_id'] as const) {
    const counts = Map.groupBy(template.products, (product) => product[key])
    expect([...counts.values()].every((rows) => rows.length >= 4), key).toBe(true)
  }
})

test('gives the home page six deals and twelve other products, and some history to show', () => {
  expect(template.products.filter((product) => product.deal_price_vnd !== null).length).toBeGreaterThanOrEqual(6)
  expect(template.products.filter((product) => product.deal_price_vnd === null).length).toBeGreaterThanOrEqual(12)
  for (const product of template.products) {
    expect(product.rating_sum ?? 0, product.slug).toBeLessThanOrEqual(5 * (product.rating_count ?? 0))
    expect(product.rating_sum ?? 0, product.slug).toBeGreaterThanOrEqual(product.rating_count ?? 0)
    expect(product.rating_count ?? 0, product.slug).toBeLessThanOrEqual(product.sold_count ?? 0)
  }
  expect(template.products.filter((product) => (product.sold_count ?? 0) > 0).length).toBeGreaterThanOrEqual(10)
})

test('gives every product both languages', () => {
  for (const product of template.products)
    expect([product.title, product.description, product.title_en, product.description_en].every(Boolean), product.slug).toBe(true)
})

test('stores every title folded, in both languages, so that it can be searched without diacritics', () => {
  const folded = Object.fromEntries(template.products.map((product) => [product.slug, product.title_folded]))
  expect(folded['ca-phe-robusta-rang-moc-500-g']).toBe('ca phe robusta rang moc 500 g plain roasted robusta coffee 500 g')
  expect(folded['den-long-lua-hoi-an']).toBe('den long lua hoi an hoi an silk lantern')
  for (const product of template.products) expect(product.title_folded, product.slug).toMatch(/^[a-z0-9]+( [a-z0-9]+)+$/)
})

test('gives every shop its description in both languages', () => {
  for (const shop of template.shops) expect([shop.description, shop.description_en].every(Boolean), shop.slug).toBe(true)
  expect(new Set(template.shops.map((shop) => shop.description_en)).size).toBe(template.shops.length)
})

test('gives the two demo accounts that can shop a wallet of 2.000.000 ₫ with the ledger entry behind it and one address a checkout would accept, and nobody else either', () => {
  const shoppers = template.users.filter((user) => user.is_demo && user.role !== 'admin').map((user) => user.id)
  expect(shoppers).toHaveLength(2)
  expect(walletVnd).toBe(2_000_000)
  for (const user of template.users) {
    const ledger = template.wallet_entries.filter((entry) => entry.user_id === user.id)
    expect(user.wallet_vnd, user.email).toBe(shoppers.includes(user.id) ? walletVnd : 0)
    expect(ledger.reduce((sum, entry) => sum + entry.amount_vnd, 0), user.email).toBe(user.wallet_vnd)
    expect(ledger.every((entry) => entry.reason === 'seed'), user.email).toBe(true)
    expect(template.addresses.filter((address) => address.user_id === user.id), user.email).toHaveLength(shoppers.includes(user.id) ? 1 : 0)
  }
  for (const { recipient, phone, line, province } of template.addresses) expect(addressOf.safeParse({ recipient, phone, line, province }).success, line).toBe(true)
})

test('holds five codes with the rules the golden set prices under the same names: three open for ten years from the seed, one that has ended and one with no use left', () => {
  const rules = (voucher: (typeof template.vouchers)[number]) => ({ kind: voucher.kind, value: voucher.value, maxDiscountVnd: voucher.max_discount_vnd, minSpendVnd: voucher.min_spend_vnd })
  const priced: Record<string, object> = golden.vouchers
  expect(template.vouchers.map((voucher) => voucher.code)).toEqual(['MAY10', 'GIAM20K', 'TET7', 'HETHAN', 'HETLUOT'])
  for (const voucher of template.vouchers) expect(priced[voucher.code], voucher.code).toMatchObject(rules(voucher))
  const seededAt = Date.parse(template.products.map((product) => product.created_at).toSorted().at(-1) ?? '')
  const open = template.vouchers.filter((voucher) => Date.parse(voucher.starts_at) <= seededAt && seededAt + 9 * 365 * 86_400_000 < Date.parse(voucher.ends_at) && voucher.used_count < voucher.usage_limit)
  expect(open.map((voucher) => voucher.code)).toEqual(['MAY10', 'GIAM20K', 'TET7'])
  expect(template.vouchers.filter((voucher) => Date.parse(voucher.ends_at) < seededAt).map((voucher) => voucher.code)).toEqual(['HETHAN'])
  expect(template.vouchers.filter((voucher) => voucher.used_count >= voucher.usage_limit).map((voucher) => voucher.code)).toEqual(['HETLUOT'])
  expect(template.vouchers.every((voucher) => /^[A-Z0-9]{3,20}$/.test(voucher.code) && voucher.active)).toBe(true)
})

const ordered = template.orders.map((order) => {
  const checkout = template.checkouts.find((each) => each.id === order.checkout_id)
  const shop = template.shops.find((each) => each.id === order.shop_id)
  const lines = template.order_items.filter((item) => item.order_id === order.id).map((item) => ({ item, product: template.products.find((each) => each.id === item.product_id), review: template.reviews.find((each) => each.order_item_id === item.id) }))
  return { order, checkout, shop, lines, events: template.order_events.filter((event) => event.order_id === order.id) }
})

test('the history adds up to exactly the figures the products carry: one visible rating for each of rating_count, their stars to rating_sum, and the units of the delivered lines to sold_count', () => {
  const delivered = ordered.filter(({ order }) => order.status === 'delivered').flatMap(({ lines }) => lines)
  for (const product of template.products) {
    const lines = delivered.filter((line) => line.product === product)
    const rated = template.reviews.filter((review) => review.product_id === product.id && review.status === 'visible')
    expect([rated.length, rated.reduce((sum, review) => sum + review.rating, 0), lines.reduce((sum, line) => sum + line.item.quantity, 0)], product.slug).toEqual([product.rating_count ?? 0, product.rating_sum ?? 0, product.sold_count ?? 0])
  }
  expect([template.checkouts.length, template.orders.length, template.order_items.length, template.order_events.length, template.reviews.length]).toEqual([29, 29, 49, 105, 43])
  expect(templateOf(products.toReversed()).reviews).toEqual(template.reviews)
})

test('every seeded order is priced as src/domain prices it, is paid in cash and moves no wallet, goes to an address a checkout would accept, and is bought by somebody who does not own the shop', () => {
  for (const { order, checkout, shop, lines } of ordered) {
    const priced = lines.map(({ item, product }) => ({ priceVnd: product?.price_vnd ?? 0, dealPriceVnd: product?.deal_price_vnd, quantity: item.quantity }))
    const { orders: [sums] } = priceCheckout([{ shopId: order.shop_id, lines: priced }])
    const kept = { subtotalVnd: order.subtotal_vnd, discountVnd: order.discount_vnd, shippingVnd: order.shipping_vnd, totalVnd: order.total_vnd }
    expect(kept, order.id).toEqual(sums)
    expect({ subtotalVnd: checkout?.subtotal_vnd, discountVnd: checkout?.discount_vnd, shippingVnd: checkout?.shipping_vnd, totalVnd: checkout?.total_vnd }, order.id).toEqual(sums)
    expect(lines.map(({ item }) => [item.unit_price_vnd, item.line_total_vnd]), order.id).toEqual(priced.map((line) => [unitPrice(line), lineTotal(line)]))
    expect([checkout?.payment_method, order.payment_status, checkout?.buyer_id === shop?.owner_id], order.id).toEqual(['cod', order.status === 'delivered' ? 'paid' : 'unpaid', false])
    expect(template.users.find((user) => user.id === checkout?.buyer_id)?.role, order.id).not.toBe('admin')
    expect(addressOf.safeParse({ recipient: order.recipient, phone: order.phone, line: order.address_line, province: order.province }).success, order.address_line).toBe(true)
  }
  expect(template.wallet_entries.every((entry) => entry.reason === 'seed')).toBe(true)
  expect(new Set(template.checkouts.map((checkout) => checkout.idempotency_key)).size).toBe(template.checkouts.length)
})

test('every seeded order reached its state by the moves src/domain allows, each made by the buyer or the seller it belongs to, before the newest product was listed; a rating is its buyer\'s, of a delivered line, and tidy', () => {
  const newest = template.products.map((product) => product.created_at).toSorted().at(-1) ?? ''
  for (const { order, checkout, shop, lines, events } of ordered) {
    expect([events[0].from_status, events[0].to_status, events[0].actor_id, events.at(-1)?.to_status], order.id).toEqual([null, 'pending', checkout?.buyer_id, order.status])
    for (const [nth, event] of events.entries()) {
      if (nth > 0) expect([event.from_status, event.actor_id, event.actor_role, canTransition(events[nth - 1].to_status, event.to_status, 'seller'), events[nth - 1].at < event.at], order.id).toEqual([events[nth - 1].to_status, shop?.owner_id, 'seller', true, true])
      expect(event.at < newest, order.id).toBe(true)
    }
    expect([order.created_at === events[0].at, order.created_at < newest, order.cancel_reason === null], order.id).toEqual([true, true, order.status !== 'cancelled'])
    for (const { review } of lines) {
      if (!review) continue
      expect([order.status, review.author_id, review.rating >= 1 && review.rating <= 5 && Number.isInteger(review.rating), tidyText(review.body) === review.body && review.body.length <= 500, review.created_at > (events.at(-1)?.at ?? '') && review.created_at < newest], review.id).toEqual(['delivered', checkout?.buyer_id, true, true, true])
    }
  }
  const reasons = template.orders.flatMap((order) => order.cancel_reason ?? [])
  expect([reasons.length, reasons.every((reason) => tidyText(reason) === reason && reason.length <= 200)]).toEqual([1, true])
})

test('a new demo is not empty: its buyer has an order on its way and one delivered line still to rate, and its seller\'s shop holds an order in every state, two of them waiting to be confirmed', () => {
  const [buyer, seller] = template.users
  const mine = ordered.filter(({ checkout }) => checkout?.buyer_id === buyer.id)
  expect(Object.fromEntries(Map.groupBy(mine, ({ order }) => order.status).entries().map(([status, held]) => [status, held.length]))).toEqual({ delivered: 6, shipping: 1 })
  const toRate = mine.filter(({ order }) => order.status === 'delivered').flatMap(({ lines }) => lines).filter((line) => !line.review)
  expect(toRate.map((line) => line.product?.slug)).toEqual([leftToRate])
  const inTheShop = ordered.filter(({ shop }) => shop?.owner_id === seller.id)
  expect(Object.fromEntries(Map.groupBy(inTheShop, ({ order }) => order.status).entries().map(([status, held]) => [status, held.length]))).toEqual({ delivered: 6, pending: 2, confirmed: 1, shipping: 1, cancelled: 1 })
  expect(ordered.filter(({ order, lines }) => order.status === 'delivered' && lines.some((line) => !line.review)).length).toBe(1)
  const neverOrdered = template.products.filter((product) => product.shop_id === template.shops[0].id && !template.order_items.some((item) => item.product_id === product.id))
  expect(neverOrdered.map((product) => product.slug), 'one product of the demo seller is left for a visitor to delete').toEqual(['hop-go-kham-xa-cu'])
})
