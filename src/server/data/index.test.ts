import { beforeEach, expect, test, vi } from 'vitest'
import { products } from '../../../seed/products.mjs'
import { templateId } from '../../../seed/template.mjs'
import { readCatalog, readHome, readWords } from './catalog'
import { ownCatalog, ownHome, ownWords, templateCatalogWith, templateWordsWith } from './index'

vi.mock('../../../seed/template.mjs', async (original) => {
  const seed = await original<typeof import('../../../seed/template.mjs')>()
  const [shop] = seed.template.shops
  const [product] = seed.template.products
  const template = {
    ...seed.template,
    shops: [...seed.template.shops, { ...shop, id: 'dong-cua', slug: 'gian-hang-dong-cua', status: 'suspended' }],
    products: [
      ...seed.template.products,
      { ...product, slug: 'mon-cho-duyet', status: 'pending' },
      { ...product, slug: 'mon-cua-gian-hang-dong-cua', shop_id: 'dong-cua' },
    ],
  }
  return { ...seed, template }
})
vi.mock('next/cache', () => ({ cacheLife: () => undefined }))
vi.mock('../db/client', () => ({ getDb: () => 'the database' }))
vi.mock('./catalog', () => ({ readCatalog: vi.fn(async () => 'the catalogue'), readHome: vi.fn(async () => 'the shelves'), readWords: vi.fn(async () => 'the words') }))

beforeEach(() => void vi.clearAllMocks())

test.each([
  ['categories', 'thu-cong'],
  ['shops', 'may-tre-la'],
  ['products', products[0].slug],
] as const)('a slug the template has among its %s gets the template catalogue', async (kind, slug) => {
  expect(await templateCatalogWith(kind, slug)).toBe('the catalogue')
  expect(readCatalog).toHaveBeenCalledExactlyOnceWith('the database', templateId)
})

test.each([
  ['categories', 'khong-co'],
  ['categories', 'may-tre-la'],
  ['shops', 'thu-cong'],
  ['products', 'thu-cong'],
  ['shops', 'gian-hang-dong-cua'],
  ['products', 'mon-cho-duyet'],
  ['products', 'mon-cua-gian-hang-dong-cua'],
  ['products', ''],
  ['products', '__proto__'],
  ['products', 'constructor'],
  ['products', `${products[0].slug} `],
  ['products', products[0].slug.toUpperCase()],
  ['products', "x' or 1=1--"],
  ['products', 'x'.repeat(5000)],
] as const)('a slug the template does not list among its %s, %j, never reaches the database', async (kind, slug) => {
  expect(await templateCatalogWith(kind, slug)).toBeUndefined()
  expect(readCatalog).not.toHaveBeenCalled()
  if (kind !== 'categories') expect(await templateWordsWith(kind, slug)).toBeUndefined()
  expect(readWords).not.toHaveBeenCalled()
})

test('the words of a page are asked of the template only for a product or a shop it lists, and of a visitor\'s sandbox for the name the page found there', async () => {
  expect([await templateWordsWith('shops', 'may-tre-la'), await templateWordsWith('products', products[0].slug), await ownWords('a-sandbox', 'products', 'only-theirs')]).toEqual(['the words', 'the words', 'the words'])
  expect(vi.mocked(readWords).mock.calls).toEqual([['the database', templateId, 'shops', 'may-tre-la'], ['the database', templateId, 'products', products[0].slug], ['the database', 'a-sandbox', 'products', 'only-theirs']])
})

test('the catalogue and the shelves of a visitor are asked of the sandbox that is named, each time they are wanted, and of no other', async () => {
  expect([await ownCatalog('a-sandbox'), await ownCatalog('a-sandbox'), await ownHome('a-sandbox')]).toEqual(['the catalogue', 'the catalogue', 'the shelves'])
  expect(vi.mocked(readCatalog).mock.calls).toEqual([['the database', 'a-sandbox'], ['the database', 'a-sandbox']])
  expect(vi.mocked(readHome).mock.calls).toEqual([['the database', 'a-sandbox']])
})
