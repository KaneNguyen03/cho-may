import { existsSync } from 'node:fs'
import { expect, test } from 'vitest'
import golden from '../evals/golden/pricing.json'
import { photos } from './photos.mjs'
import { products } from './products.mjs'
import { addressOf } from '../src/server/data/address'
import { template, templateId, templateOf, walletVnd } from './template.mjs'

const ids = (rows: { id: string }[]) => new Set(rows.map((row) => row.id))

test('holds 8 categories, 6 shops, 48 products and one sandbox, the template', () => {
  expect(template.categories).toHaveLength(8)
  expect(template.shops).toHaveLength(6)
  expect(template.products).toHaveLength(48)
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

test('gives every product a photograph of its own, cut to both sizes and credited', () => {
  expect(new Set(template.product_images.map((image) => image.product_id))).toEqual(ids(template.products))
  for (const image of template.product_images)
    for (const side of [400, 800])
      expect(existsSync(new URL(`../public/catalog/${image.path}-${side}.webp`, import.meta.url)), image.path).toBe(true)
  expect(new Set(template.product_images.map((image) => image.path)).size).toBe(48)
  expect(template.product_images.map((image) => image.path).sort()).toEqual(photos.map((credit) => credit.photo).sort())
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
