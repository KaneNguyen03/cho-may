import { existsSync } from 'node:fs'
import { expect, test } from 'vitest'
import { template, templateId } from './template.mjs'

const ids = (rows: { id: string }[]) => new Set(rows.map((row) => row.id))

test('holds 8 categories, 3 shops, 18 products and one sandbox, the template', () => {
  expect(template.categories).toHaveLength(8)
  expect(template.shops).toHaveLength(3)
  expect(template.products).toHaveLength(18)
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

test('puts every product in a shop and a category of the template, and uses every category', () => {
  const shops = ids(template.shops)
  const categories = ids(template.categories)
  for (const product of template.products) {
    expect(shops.has(product.shop_id ?? ''), product.slug).toBe(true)
    expect(categories.has(product.category_id ?? ''), product.slug).toBe(true)
  }
  expect(new Set(template.products.map((product) => product.category_id))).toEqual(categories)
})

test('gives every product one photograph, and the photograph exists', () => {
  expect(new Set(template.product_images.map((image) => image.product_id))).toEqual(ids(template.products))
  for (const image of template.product_images)
    expect(existsSync(new URL(`../design/looks/img/${image.path}`, import.meta.url)), image.path).toBe(true)
  expect(new Set(template.product_images.map((image) => image.path)).size).toBe(18)
})

test('gives every product both languages', () => {
  for (const product of template.products)
    expect([product.title, product.description, product.title_en, product.description_en].every(Boolean), product.slug).toBe(true)
})
