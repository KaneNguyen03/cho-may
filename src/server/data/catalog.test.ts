import { sql } from 'drizzle-orm'
import { afterAll, beforeAll, expect, test } from 'vitest'
import { products } from '../../../seed/products.mjs'
import { writeTemplate } from '../../../seed/run.mjs'
import { template, templateId } from '../../../seed/template.mjs'
import { migratedDatabase, noDatabase } from '../db/testing'
import { readCatalog, readHome } from './catalog'

const otherSandbox = '00000000-0000-4000-8000-0000000000ff'
const slugs = (rows: { slug: string }[]) => rows.map((row) => row.slug)
const seeded = (keep: (product: (typeof products)[number]) => boolean) => products.filter(keep).map((product) => product.slug)
const onDeal = (product: (typeof products)[number]) => 'deal_price_vnd' in product
const all = () => true
const deals = (keep: typeof onDeal = all) => seeded((product) => onDeal(product) && keep(product)).slice(0, 6)
const fresh = (keep: typeof onDeal = all) => seeded((product) => !onDeal(product) && keep(product)).slice(0, 12)
const [firstDeal] = products.filter(onDeal)
const [firstFresh] = products.filter((product) => !onDeal(product))

let database: Awaited<ReturnType<typeof migratedDatabase>>

beforeAll(async () => {
  if (noDatabase) return
  database = await migratedDatabase()
  await writeTemplate(database.url)
})

afterAll(async () => {
  await database?.close()
})

test.skipIf(noDatabase)('the template home has the eight categories, six deals and twelve new arrivals, newest first', async () => {
  const home = await readHome(database.db, templateId)
  expect(slugs(home.categories)).toEqual(template.categories.map((category) => category.slug))
  expect(slugs(home.deals)).toEqual(deals())
  expect(slugs(home.fresh)).toEqual(fresh())
  expect(home.deals[0]).toMatchObject({
    title: firstDeal.title,
    priceVnd: firstDeal.price_vnd,
    dealPriceVnd: firstDeal.deal_price_vnd,
    stock: firstDeal.stock,
  })
  expect(home.fresh[0]).toMatchObject({ photo: firstFresh.photo, titleEn: firstFresh.title_en, soldCount: firstFresh.sold_count ?? 0 })
})

test.skipIf(noDatabase)('the template catalogue has every category, shop and product of the seed, newest first', async () => {
  const catalog = await readCatalog(database.db, templateId)
  expect(slugs(catalog.categories)).toEqual(template.categories.map((category) => category.slug))
  expect(catalog.shops).toEqual(template.shops.map(({ slug, name, description, description_en, province, picture }) => ({ slug, name, description, descriptionEn: description_en, province, picture })))
  expect(slugs(catalog.products)).toEqual(seeded(all))
  expect(catalog.products[0]).toEqual({
    slug: firstDeal.slug,
    title: firstDeal.title,
    titleEn: firstDeal.title_en,
    description: firstDeal.description,
    descriptionEn: firstDeal.description_en,
    titleFolded: 'hong tra bao loc 200 g bao loc black tea 200 g',
    priceVnd: firstDeal.price_vnd,
    dealPriceVnd: firstDeal.deal_price_vnd,
    stock: firstDeal.stock,
    ratingSum: firstDeal.rating_sum,
    ratingCount: firstDeal.rating_count,
    soldCount: firstDeal.sold_count,
    category: firstDeal.category,
    shop: firstDeal.shop,
    province: template.shops.find((shop) => shop.slug === firstDeal.shop)?.province,
    photos: [{ photo: firstDeal.photo, alt: firstDeal.alt }],
  })
  expect(catalog.products.map((product) => product.photos)).toEqual(products.map(({ photo, alt }) => [{ photo, alt }]))
})

test.skipIf(noDatabase)('a product with a second photograph is listed once, with its first one', async () => {
  await database.db.execute(sql`
    insert into product_images (sandbox_id, product_id, position, kind, path, width, height, alt)
    select sandbox_id, id, 1, 'library', 'gio-may', 800, 800, 'Ảnh thứ hai'
    from products where sandbox_id = ${templateId} and slug = ${firstFresh.slug}`)
  const home = await readHome(database.db, templateId)
  expect(slugs(home.fresh)).toEqual(fresh())
  expect(home.fresh[0]).toMatchObject({ slug: firstFresh.slug, photo: firstFresh.photo })
  const catalog = await readCatalog(database.db, templateId)
  expect(slugs(catalog.products)).toEqual(seeded(all))
  expect(catalog.products.find((product) => product.slug === firstFresh.slug)?.photos).toEqual([
    { photo: firstFresh.photo, alt: firstFresh.alt },
    { photo: 'gio-may', alt: 'Ảnh thứ hai' },
  ])
})

test.skipIf(noDatabase)('home lists only active products of active shops, and only from the sandbox asked for', async () => {
  const client = await database.db.$client.connect()
  try {
    for (const table of ['sandboxes', 'users', 'shops', 'categories', 'products', 'product_images']) {
      const key = table === 'sandboxes' ? 'id' : 'sandbox_id'
      await client.query(`create temp table copied as select * from ${table} where ${key} = $1`, [templateId])
      await client.query(`update copied set ${key} = $1`, [otherSandbox])
      if (table === 'sandboxes') await client.query(`update copied set is_template = false, expires_at = now() + interval '1 day'`)
      if (table === 'users') await client.query('update copied set wallet_vnd = 0')
      await client.query(`insert into ${table} select * from copied`)
      await client.query('drop table copied')
    }
  } finally {
    client.release()
  }
  await database.db.execute(sql`update products set status = 'hidden' where sandbox_id = ${templateId} and slug = 'non-la-co-dan-tay'`)
  await database.db.execute(sql`update products set status = 'pending' where sandbox_id = ${templateId} and slug = 'dau-tay-da-lat-500-g'`)
  await database.db.execute(sql`update shops set status = 'suspended' where sandbox_id = ${templateId} and slug = 'tiem-pho-nho'`)

  const home = await readHome(database.db, templateId)
  const gone = (product: (typeof products)[number]) =>
    product.shop === 'tiem-pho-nho' || ['non-la-co-dan-tay', 'dau-tay-da-lat-500-g'].includes(product.slug)
  expect(slugs(home.deals)).toEqual(deals((product) => !gone(product)))
  expect(slugs(home.fresh)).toEqual(fresh((product) => !gone(product)))

  const other = await readHome(database.db, otherSandbox)
  expect(slugs(other.deals)).toEqual(deals())
  expect(slugs(other.fresh)).toEqual(fresh())
  expect(await readHome(database.db, '00000000-0000-4000-8000-0000000000aa')).toEqual({ categories: [], deals: [], fresh: [] })

  const catalog = await readCatalog(database.db, templateId)
  expect(slugs(catalog.products)).toEqual(seeded((product) => !gone(product)))
  expect(slugs(catalog.shops)).toEqual(template.shops.map((shop) => shop.slug).filter((slug) => slug !== 'tiem-pho-nho'))
  const copied = await readCatalog(database.db, otherSandbox)
  expect(slugs(copied.products)).toEqual(seeded(all))
  expect(slugs(copied.shops)).toEqual(template.shops.map((shop) => shop.slug))
  expect(await readCatalog(database.db, '00000000-0000-4000-8000-0000000000aa')).toEqual({ categories: [], shops: [], products: [] })
})
