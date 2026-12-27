import { connect, createServer, type AddressInfo } from 'node:net'
import { sql } from 'drizzle-orm'
import { drizzle } from 'drizzle-orm/node-postgres'
import { afterAll, beforeAll, expect, test } from 'vitest'
import { products } from '../../../seed/products.mjs'
import { writeTemplate } from '../../../seed/run.mjs'
import { template, templateId } from '../../../seed/template.mjs'
import * as schema from '../db/schema'
import { migratedDatabase, noDatabase } from '../db/testing'
import { readCatalog, readHome, readWords } from './catalog'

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
  expect(catalog.shops).toEqual(template.shops.map(({ slug, name, province, picture }) => ({ slug, name, province, picture })))
  expect(slugs(catalog.products)).toEqual(seeded(all))
  expect(catalog.products[0]).toEqual({
    slug: firstDeal.slug,
    title: firstDeal.title,
    titleEn: firstDeal.title_en,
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
  expect(JSON.stringify(catalog)).not.toContain(firstDeal.description.slice(0, 20))
})

test.skipIf(noDatabase)('the words of a product and of a shop are read for their own page alone: the description in both languages, every photograph of a product and the words of its shop; nothing for a name that is not on sale, not open or made up', async () => {
  const shop = template.shops.find((each) => each.slug === firstDeal.shop)
  const ofItsShop = { description: shop?.description, descriptionEn: shop?.description_en }
  expect(await readWords(database.db, templateId, 'products', firstDeal.slug)).toEqual({ description: firstDeal.description, descriptionEn: firstDeal.description_en, photos: [{ photo: firstDeal.photo, alt: firstDeal.alt }], shop: ofItsShop })
  expect(await readWords(database.db, templateId, 'shops', firstDeal.shop)).toEqual({ ...ofItsShop, photos: [], shop: ofItsShop })
  const waits = template.products.find((product) => product.status === 'pending')?.slug ?? ''
  for (const [of, slug] of [['products', waits], ['products', firstDeal.shop], ['shops', firstDeal.slug], ['products', "x' or '1'='1"], ['shops', ''], ['products', 'x'.repeat(5_000)]] as const) expect(await readWords(database.db, templateId, of, slug), slug.slice(0, 30)).toBeUndefined()
  expect(await readWords(database.db, '00000000-0000-4000-8000-0000000000aa', 'products', firstDeal.slug)).toBeUndefined()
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
  expect(catalog.products.find((product) => product.slug === firstFresh.slug)?.photos).toEqual([{ photo: firstFresh.photo, alt: firstFresh.alt }])
  expect((await readWords(database.db, templateId, 'products', firstFresh.slug))?.photos).toEqual([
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
  for (const [of, slug] of [['products', 'non-la-co-dan-tay'], ['products', 'dau-tay-da-lat-500-g'], ['shops', 'tiem-pho-nho'], ['products', products.find((product) => product.shop === 'tiem-pho-nho')?.slug ?? '']] as const) {
    expect(await readWords(database.db, templateId, of, slug), slug).toBeUndefined()
    expect(await readWords(database.db, otherSandbox, of, slug), slug).toBeDefined()
  }
  const copied = await readCatalog(database.db, otherSandbox)
  expect(slugs(copied.products)).toEqual(seeded(all))
  expect(slugs(copied.shops)).toEqual(template.shops.map((shop) => shop.slug))
  expect(await readCatalog(database.db, '00000000-0000-4000-8000-0000000000aa')).toEqual({ categories: [], shops: [], products: [] })
})

async function onTheWire(read: (db: typeof database.db) => Promise<unknown>) {
  const server = new URL(database.url)
  const bytes = { sentByTheDatabase: 0, sentToIt: 0 }
  const proxy = createServer((client) => {
    const upstream = connect(Number(server.port), server.hostname)
    client.on('data', (chunk) => (bytes.sentToIt += chunk.length))
    upstream.on('data', (chunk) => (bytes.sentByTheDatabase += chunk.length))
    client.pipe(upstream).pipe(client)
    for (const each of [client, upstream]) each.on('error', () => each.destroy())
  })
  await new Promise<void>((listening) => proxy.listen(0, '127.0.0.1', listening))
  const through = new URL(database.url)
  Object.assign(through, { hostname: '127.0.0.1', port: String((proxy.address() as AddressInfo).port) })
  const counted = drizzle({ connection: through.href, schema })
  try {
    await Promise.all(Array.from({ length: 6 }, () => counted.execute(sql`select pg_sleep(0.05)`)))
    Object.assign(bytes, { sentByTheDatabase: 0, sentToIt: 0 })
    await read(counted)
    return bytes
  } finally {
    await counted.$client.end()
    proxy.close()
  }
}

test.skipIf(noDatabase)('what one read of the catalogue takes from the database, counted on the wire with connections already open: a listing page stays under 16 kB', async () => {
  const measured = { catalogue: await onTheWire((db) => readCatalog(db, templateId)), home: await onTheWire((db) => readHome(db, templateId)), wordsOfAProduct: await onTheWire((db) => readWords(db, templateId, 'products', firstDeal.slug)), wordsOfAShop: await onTheWire((db) => readWords(db, templateId, 'shops', firstDeal.shop)) }
  console.log(`catalogue cost on the wire, in bytes: ${JSON.stringify(measured)}`)
  expect(measured.catalogue.sentByTheDatabase).toBeGreaterThan(5_000)
  expect(measured.catalogue.sentByTheDatabase).toBeLessThan(16_000)
})
