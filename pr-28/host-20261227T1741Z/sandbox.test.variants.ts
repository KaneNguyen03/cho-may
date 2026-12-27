import { randomInt, randomUUID } from 'node:crypto'
import { eq, sql } from 'drizzle-orm'
import { Client } from 'pg'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test, vi } from 'vitest'
import { writeTemplate } from '../../../seed/run.mjs'
import { template, templateId } from '../../../seed/template.mjs'
import { mostVnd } from '../../domain/money'
import { products, sandboxes, shops, users } from '../db/schema'
import { asAnotherSandbox, everyFunctionIn, migratedDatabase, noDatabase, rowsIn, strangersMark, withoutTheMark } from '../db/testing'
import { readCatalog, readHome, readWords } from './catalog'
import { changeCategory, longestCategoryName } from './categories'
import { placeOrder } from './checkout'
import { longestDetail } from './audit'
import { addressKey, adminActionsPerSandbox, cartLines, categoriesPerSandbox, checkoutsPerSandbox, limits, photosPerProduct, productsPerShop, reviewsPerSandbox, sandboxesAlive, sandboxesAlivePerAddress, shopsPerSandbox, uploadsPerSandbox, vouchersPerSandbox } from './limits'
import { longestReason, moveOrder, readOrders } from './orders'
import { createProduct, moveProduct, readForReview } from './products'
import { hideReview, longestReview, readReviews, writeReview } from './reviews'
import { createSandbox, removeExpired } from './sandbox'
import { searchProducts, searchWithinLimit } from './search'
import { library, longest, moveShop, openShop, saveShop } from './shops'
import { enterAs, readVisitor, suspendUser, type Actor } from './users'
import { changeVoucher } from './vouchers'

type Database = Awaited<ReturnType<typeof migratedDatabase>>['db']

const reads: Record<string, (db: Database, sandboxId: string) => Promise<unknown>> = {
  'catalog.readHome': readHome,
  'catalog.readCatalog': readCatalog,
  'catalog.readWords': async (db, sandboxId) => {
    await db.execute(sql`update products set slug = replace(slug, ${strangersMark}, '') where sandbox_id = ${sandboxId}`)
    await db.execute(sql`update shops set slug = replace(slug, ${strangersMark}, '') where sandbox_id = ${sandboxId}`)
    return { ofAProduct: await readWords(db, sandboxId, 'products', 'non-la-co-dan-tay'), ofAShop: await readWords(db, sandboxId, 'shops', 'may-tre-la') }
  },
  'search.searchProducts': (db, sandboxId) => searchProducts(db, sandboxId, 'ca phe'),
  'search.searchWithinLimit': (db, sandboxId) => searchWithinLimit(db, sandboxId, 'ca phe', '198.51.100.9'),
  'reviews.readReviews': async (db, sandboxId) => {
    await db.execute(sql`update products set slug = replace(slug, ${strangersMark}, '') where sandbox_id = ${sandboxId}`)
    return (await readReviews(db, sandboxId, 'non-la-co-dan-tay')).reviews
  },
}
const byTheActor = 'it takes an actor, never a sandbox: the authorisation matrix tries it as every caller, and cart.test.ts from a second sandbox with a cart of its own'
const bySeller = 'it takes an actor, never a sandbox: the authorisation matrix tries it as every caller, and products.test.ts and shops.test.ts as a seller of a second sandbox with the same shop'
const byUploader = 'it takes an actor, never a sandbox: the authorisation matrix tries it as every caller, and src/server/media/upload.test.ts as a seller of a second sandbox'
const bySellerOfOrders = 'it takes an actor, never a sandbox: the authorisation matrix tries it as every caller, and orders.test.ts as the same seller of a second sandbox, whose orders have the same ids'
const byAdmin = 'it takes an actor, never a sandbox: the authorisation matrix tries it as every caller, and users.admin.test.ts as the admin of a second sandbox, whose accounts have the same ids'
const byModerator = 'it takes an actor, never a sandbox: the authorisation matrix tries it as every caller, the admin of a second sandbox among them, whose products, shops and ratings have the same ids, and moderation.test.ts as every caller who does not administer'
const byAdminOfTheMarket = 'it takes an actor, never a sandbox: the authorisation matrix tries it as every caller, the admin of a second sandbox among them, whose categories, codes and orders have the same ids and names, and categories.test.ts, vouchers.test.ts and orders.test.ts as every caller who does not administer'
const ofCheckout = 'it takes an actor, never a sandbox: the authorisation matrix tries it as every caller, and checkout.test.ts from a second sandbox with orders of its own'
const notTriedBecause = {
  'address.readAddress': ofCheckout,
  'audit.administering': 'it builds the condition an admin\'s statements carry and asks nothing itself',
  'audit.readAudit': byAdmin,
  'audit.record': 'it writes one line under the sandbox of the actor it is given, inside the transaction of an admin\'s change, each of which the matrix tries',
  'cart.addToCart': byTheActor,
  'cart.readCart': byTheActor,
  'cart.removeFromCart': byTheActor,
  'cart.setQuantity': byTheActor,
  'cart.shopping': 'it builds the condition the cart and the checkout carry and asks nothing itself',
  'checkout.lockedBuyer': 'it locks the rows of the actor it is given inside a transaction and hands back nothing of a sandbox',
  'categories.changeCategory': byAdminOfTheMarket,
  'categories.readCategories': byAdminOfTheMarket,
  'checkout.placeOrder': ofCheckout,
  'checkout.readCheckout': ofCheckout,
  'checkout.seenAs': 'it asks the database nothing',
  'index.databaseAnswers': 'it asks for no row',
  'index.ownCatalog': 'it hands the sandbox it is given to catalog.readCatalog, which is tried here',
  'index.ownReviews': 'it hands the sandbox it is given to reviews.readReviews, which is tried here',
  'index.ownHome': 'it hands the sandbox it is given to catalog.readHome, which is tried here',
  'index.ownWords': 'it hands the sandbox it is given to catalog.readWords, which is tried here',
  'index.templateCatalog': 'it reads the template only and takes no sandbox',
  'index.templateCatalogWith': 'it reads the template only and takes no sandbox',
  'index.templateHome': 'it reads the template only and takes no sandbox',
  'index.templateReviews': 'it reads the template only and takes no sandbox',
  'index.templateReviewsWith': 'it reads the template only and takes no sandbox',
  'index.templateWords': 'it reads the template only and takes no sandbox',
  'index.templateWordsWith': 'it reads the template only and takes no sandbox',
  'limits.addressKey': 'it asks the database nothing',
  'limits.giveBack': 'it counts in rate_limits, which belongs to no sandbox',
  'limits.secretKey': 'it asks the database nothing',
  'limits.withinLimit': 'it counts in rate_limits, which belongs to no sandbox',
  'orders.cancelOrder': ofCheckout,
  'orders.countShopOrders': bySellerOfOrders,
  'orders.moveOrder': bySellerOfOrders,
  'orders.readAllOrders': byAdminOfTheMarket,
  'orders.readShopOrder': bySellerOfOrders,
  'orders.readShopOrders': bySellerOfOrders,
  'orders.readOrder': ofCheckout,
  'orders.readOrders': ofCheckout,
  'products.createProduct': bySeller,
  'products.deleteProduct': bySeller,
  'products.moveProduct': byModerator,
  'products.readForReview': byModerator,
  'products.readProduct': bySeller,
  'products.readProducts': bySeller,
  'products.readQueue': byModerator,
  'products.reviewedAs': 'it asks the database nothing',
  'products.saveProduct': bySeller,
  'products.showOrHide': bySeller,
  'reviews.hideReview': byModerator,
  'reviews.readRatings': byModerator,
  'reviews.writeReview': 'it takes an actor, never a sandbox: the authorisation matrix tries it as every caller, and reviews.test.ts as the same buyer of a second sandbox, where the line has the same id',
  'sandbox.Refusal': 'it is the error a refused attempt throws and asks nothing',
  'sandbox.createSandbox': 'it writes under an id it has just made',
  'sandbox.removeExpired': 'it takes no sandbox, and its own tests hold what it may remove',
  'sandbox.stillOpen': 'it builds the condition the reads carry and asks nothing itself',
  'sandbox.unlessRefused': 'it runs the work it is given in one transaction and asks nothing itself',
  'sandbox.writtenHere': 'it builds a condition that names the template\'s ids and asks nothing itself',
  'shops.fieldsOf': 'it asks the database nothing',
  'shops.line': 'it asks the database nothing',
  'shops.countWaiting': byModerator,
  'shops.moveShop': byModerator,
  'shops.openShop': bySeller,
  'shops.readShop': bySeller,
  'shops.readShops': byModerator,
  'shops.saveShop': bySeller,
  'shops.selling': 'it builds the condition a seller\'s statements carry and asks nothing itself',
  'shops.underANewSlug': 'it makes an address and hands it to the write it is given, which is one of the rows here',
  'uploads.attemptUpload': byUploader,
  'uploads.claimUpload': byUploader,
  'uploads.pathnameOf': 'it asks the database nothing',
  'uploads.readUpload': 'it takes the sandbox of a session and an id, and the template holds no photograph to compare with: the authorisation matrix tries it as every caller, and src/server/media/upload.test.ts from a second sandbox, as nobody and for a sandbox that has ended',
  'uploads.removeQueuedFiles': 'it takes no sandbox: src/server/media/sweep.test.ts holds what it may remove, with two sandboxes side by side',
  'uploads.settleUpload': byUploader,
  'uploads.unheldFiles': 'it takes no sandbox and answers with names it was given',
  'users.enterAs': 'it takes a session, never a sandbox: the authorisation matrix tries it as every caller',
  'users.reactivateUser': byAdmin,
  'users.readUsers': byAdmin,
  'users.readVisitor': 'it takes a session, never a sandbox: the authorisation matrix tries it as every caller',
  'users.register': 'it takes a session, never a sandbox: the authorisation matrix tries it as every caller',
  'users.signIn': 'it takes a session, never a sandbox: the authorisation matrix tries it as every caller',
  'users.signOut': 'it takes a session, never a sandbox: the authorisation matrix tries it as every caller',
  'users.startOver': 'it takes a session, never a sandbox: the authorisation matrix tries it as every caller',
  'users.suspendUser': byAdmin,
  'vouchers.changeVoucher': byAdminOfTheMarket,
  'vouchers.readAllVouchers': byAdminOfTheMarket,
  'vouchers.readVouchers': ofCheckout,
  'vouchers.voucherFor': 'it takes an actor, never a sandbox: checkout.test.ts asks through readCheckout for a code that only another sandbox has',
  'wallet.readWallet': ofCheckout,
}
const outsideTheDataLayer = {
  'actor.clientAddress': 'it reads one header of the request',
  'actor.dropSession': 'it writes the cookie',
  'actor.getActor': 'it asks through users.readVisitor',
  'actor.getVisitor': 'it asks through users.readVisitor',
  'actor.keepSession': 'it writes the cookie',
  'actor.orResting': 'it runs the call it is given and asks nothing itself',
  'actor.sessionHash': 'it reads the cookie',
  'bearer.sentWithTheSecret': 'it compares a header with a secret',
  'passwords.hashPassword': 'it asks the database nothing',
  'passwords.verifyPassword': 'it asks the database nothing',
  'session.cookieOptions': 'it asks the database nothing',
  'session.hashToken': 'it asks the database nothing',
  'session.issueToken': 'it asks the database nothing',
  'session.issuedHash': 'it asks the database nothing',
}
const strings = (answer: unknown): string[] =>
  typeof answer === 'string' ? [answer] : answer !== null && typeof answer === 'object' ? Object.values(answer).flatMap(strings) : []
const dataLayer = new URL('.', import.meta.url)
const copied = { users: 8, shops: 6, categories: 8, products: 51, product_images: 51, addresses: 2, wallet_entries: 2, vouchers: 5, checkouts: 29, orders: 29, order_items: 49, order_events: 105, reviews: 43, audit_log: 4 }
const seeded = { ...copied, sessions: 0, cart_items: 0, voucher_redemptions: 0, uploads: 0 }
const thisHour = () => Math.floor(Date.now() / 3_600_000) * 3_600_000 + 1_000

test('every function of every file in the data layer is tried from another sandbox, or named with the reason it is not', { timeout: 60_000 }, async () => {
  const found = await everyFunctionIn(dataLayer)
  expect(found).toContain('catalog.readCatalog')
  expect(found).toEqual([...Object.keys(reads), ...Object.keys(notTriedBecause)].toSorted())
})

test('src/server/auth, which lint keeps away from the database, holds only functions named here with what they do instead', { timeout: 60_000 }, async () => {
  expect(await everyFunctionIn(new URL('../auth/', dataLayer))).toEqual(Object.keys(outsideTheDataLayer).toSorted())
})

describe.skipIf(noDatabase)('sandboxes, in a database that holds the template', { timeout: 60_000 }, () => {
  let database: Awaited<ReturnType<typeof migratedDatabase>>
  let visitors = 0
  const rows = async <Row>(query: ReturnType<typeof sql>) => (await database.db.execute(query)).rows as Row[]
  const alive = async () => (await rows<{ id: string }>(sql`select id from sandboxes where not is_template order by created_at, id`)).map(({ id }) => id)
  const expire = (id: string) => database.db.execute(sql`update sandboxes set expires_at = now() - interval '1 second' where id = ${id}`)
  const counts = async (sandboxId: string) => {
    const carrying = await rows<{ name: string }>(
      sql`select table_name::text as name from information_schema.columns where table_schema = 'public' and column_name = 'sandbox_id'`,
    )
    const counted = carrying.map(async ({ name }) => {
      const [{ held }] = await rows<{ held: number }>(sql`select count(*)::int as held from ${sql.identifier(name)} where sandbox_id = ${sandboxId}`)
      return [name, held] as const
    })
    return Object.fromEntries(await Promise.all(counted))
  }

  async function open(address = `203.0.113.${++visitors}`) {
    const made = await createSandbox(address, database.db)
    if ('refused' in made) throw new Error(`refused: ${made.refused}`)
    return made
  }

  beforeAll(async () => {
    database = await migratedDatabase()
    await writeTemplate(database.url)
  }, 60_000)

  afterAll(async () => {
    await database?.close()
  })

  beforeEach(async () => {
    vi.stubEnv('IP_HASH_SECRET', 's'.repeat(40))
    vi.useFakeTimers({ toFake: ['Date'], now: thisHour() })
    await database.db.execute(sql`delete from rate_limits`)
    await database.db.execute(sql`delete from sandboxes where not is_template`)
  })

  afterEach(() => {
    vi.unstubAllEnvs()
    vi.useRealTimers()
  })

  test('a copy has the counts, the ids and the rows of the template, with its times moved up to now, and lives 24 hours', async () => {
    const made = await open()
    expect(await counts(made.id)).toEqual(seeded)
    expect(await counts(templateId)).toEqual(seeded)
    for (const table of Object.keys(copied)) {
      const of = (sandboxId: string) =>
        rows(sql`select to_jsonb(each) - 'sandbox_id' - 'created_at' - 'starts_at' - 'ends_at' - 'at' as kept from ${sql.identifier(table)} each where sandbox_id = ${sandboxId} order by id`)
      expect(await of(made.id), table).toEqual(await of(templateId))
    }
    const moved = await rows<{ seconds: string; newest: string }>(sql`
      with stamped as (
        select sandbox_id, id, created_at from users union all
        select sandbox_id, id, created_at from shops union all
        select sandbox_id, id, created_at from products)
      select distinct extract(epoch from copy.created_at - seed.created_at) as seconds,
        extract(epoch from now() - max(copy.created_at) over ()) as newest
      from stamped copy join stamped seed using (id)
      where copy.sandbox_id = ${made.id} and seed.sandbox_id = ${templateId}`)
    expect(moved).toHaveLength(1)
    expect(Number(moved[0].seconds)).toBeGreaterThan(0)
    expect(Math.abs(Number(moved[0].newest))).toBeLessThan(60)
    const codes = await rows(sql`
      select distinct extract(epoch from copy.starts_at - seed.starts_at) as began, extract(epoch from copy.ends_at - seed.ends_at) as ended
      from vouchers copy join vouchers seed using (id) where copy.sandbox_id = ${made.id} and seed.sandbox_id = ${templateId}`)
    expect(codes).toEqual([{ began: moved[0].seconds, ended: moved[0].seconds }])
    expect(await rows(sql`select code from vouchers where sandbox_id = ${made.id} and starts_at <= now() and now() < ends_at and used_count < usage_limit order by code`)).toEqual([{ code: 'GIAM20K' }, { code: 'MAY10' }, { code: 'TET7' }])
    const [kept] = await rows(sql`select is_template, extract(epoch from expires_at - created_at)::int / 3600 as hours from sandboxes where id = ${made.id}`)
    expect(kept).toEqual({ is_template: false, hours: 24 })
    expect(made.expiresAt?.getTime()).toBeGreaterThan(Date.now() + 23 * 3_600_000)
  })

  test('the reads answer for a new sandbox as they answer for the template', async () => {
    const made = await open()
    expect(await readCatalog(database.db, made.id)).toEqual(await readCatalog(database.db, templateId))
    expect(await readHome(database.db, made.id)).toEqual(await readHome(database.db, templateId))
    expect(await searchProducts(database.db, made.id, 'ca phe')).toEqual(await searchProducts(database.db, templateId, 'ca phe'))
  })

  test.each(Object.keys(reads))('%s, called as an actor of another sandbox, gets the rows of that sandbox and of no other', async (name) => {
    const read = (sandboxId: string) => reads[name](database.db, sandboxId)
    const alone = await read(templateId)
    expect(rowsIn(alone)).not.toEqual([])
    const [mine, theirs] = [await open(), await open()]
    const asThem = await asAnotherSandbox(database.db, theirs.id, read)
    expect(JSON.stringify(asThem)).toContain(strangersMark)
    expect(strings(asThem).filter((text) => !text.endsWith(strangersMark))).toEqual([])
    expect(withoutTheMark(asThem)).toEqual(withoutTheMark(alone))
    expect(await read(mine.id)).toEqual(alone)
    expect(await read(templateId)).toEqual(alone)
    const [empty] = await database.db.insert(sandboxes).values({ expiresAt: sql`now() + interval '1 hour'` }).returning()
    expect(rowsIn(await read(empty.id))).toEqual([])
  })

  test.each(Object.keys(reads))('%s cannot reach a sandbox that has expired', async (name) => {
    const made = await open()
    expect(rowsIn(await reads[name](database.db, made.id))).not.toEqual([])
    await expire(made.id)
    expect(rowsIn(await reads[name](database.db, made.id))).toEqual([])
  })

  test('what a visitor changes is seen in their sandbox only, never in another one or in the template', async () => {
    const [mine, theirs] = [await open(), await open()]
    const before = { theirs: await readCatalog(database.db, theirs.id), template: await readCatalog(database.db, templateId) }
    await database.db.update(products).set({ title: 'Của riêng tôi', titleFolded: 'cua rieng toi' }).where(eq(products.sandboxId, mine.id))
    expect(await readCatalog(database.db, theirs.id)).toEqual(before.theirs)
    expect(await readCatalog(database.db, templateId)).toEqual(before.template)
    expect(await searchProducts(database.db, theirs.id, 'cua rieng toi')).toEqual([])
    expect(await searchProducts(database.db, templateId, 'cua rieng toi')).toEqual([])
    expect(await searchProducts(database.db, mine.id, 'cua rieng toi')).toHaveLength(before.template.products.length)
  })

  test('a row that points into another sandbox is refused', async () => {
    const [mine, theirs] = [await open(), await open()]
    const [buyer] = await database.db.select().from(users).where(eq(users.sandboxId, theirs.id)).orderBy(users.id).limit(1)
    const theirShop = { sandboxId: theirs.id, ownerId: buyer.id, name: 'Riêng', slug: 'rieng', description: '', province: 'Huế' }
    const [{ id: shopId }] = await database.db.insert(shops).values(theirShop).returning()
    const [product] = await database.db.select().from(products).where(eq(products.sandboxId, mine.id)).limit(1)
    const pointing = { ...product, id: randomUUID(), slug: 'tro-sang', shopId }
    await expect(database.db.insert(products).values(pointing)).rejects.toMatchObject({ cause: { constraint: 'products_shop' } })
    await database.db.insert(products).values({ ...pointing, sandboxId: theirs.id })
    const refused = (query: ReturnType<typeof sql>, constraint: string) => expect(database.db.execute(query), constraint).rejects.toMatchObject({ cause: { constraint } })
    const [{ id: onlyTheirs }] = await rows<{ id: string }>(sql`insert into users (sandbox_id, email, display_name, role) values (${theirs.id}, 'rieng@chomay.example', 'Riêng', 'seller') returning id`)
    await refused(sql`insert into shops (sandbox_id, owner_id, name, slug, description, province) values (${mine.id}, ${onlyTheirs}, 'Trỏ sang', 'tro-sang', '', 'Huế')`, 'shops_owner')
    await refused(sql`insert into product_images (sandbox_id, product_id, position, kind, path, width, height, alt) values (${mine.id}, ${pointing.id}, 0, 'library', '/x.webp', 1, 1, '')`, 'product_images_product')
    await refused(sql`insert into sessions (token_hash, sandbox_id, user_id, expires_at) values ('tro-sang', ${mine.id}, ${onlyTheirs}, now() + interval '1 hour')`, 'sessions_user')
    await refused(sql`insert into cart_items (sandbox_id, user_id, product_id, quantity) values (${mine.id}, ${onlyTheirs}, ${product.id}, 1)`, 'cart_items_user')
    await refused(sql`insert into cart_items (sandbox_id, user_id, product_id, quantity) values (${mine.id}, ${buyer.id}, ${pointing.id}, 1)`, 'cart_items_product')
  })

  test('clean-up removes the expired sandboxes with their rows and the counters of windows long over, and nothing else', async () => {
    const [kept, gone, alsoGone] = [await open(), await open(), await open()]
    await database.db.execute(sql`
      insert into cart_items (sandbox_id, user_id, product_id, quantity)
      select u.sandbox_id, u.id, (select min(id::text)::uuid from products where sandbox_id = u.sandbox_id), 1
      from users u where u.sandbox_id in (${kept.id}, ${gone.id}) and u.is_demo and u.role = 'buyer'`)
    await expire(gone.id)
    await expire(alsoGone.id)
    await database.db.execute(sql`insert into rate_limits values ('search:old', now() - interval '25 hours', 9), ('search:recent', now() - interval '23 hours', 9)`)
    expect(await removeExpired(database.db)).toEqual({ sandboxes: 2, counters: 1 })
    expect(await removeExpired(database.db)).toEqual({ sandboxes: 0, counters: 0 })
    expect(await alive()).toEqual([kept.id])
    expect(await counts(templateId)).toEqual(seeded)
    expect(await counts(kept.id)).toEqual({ ...seeded, cart_items: 1 })
    expect(new Set(Object.values(await counts(gone.id)))).toEqual(new Set([0]))
    const counters = await rows<{ key: string }>(sql`select key from rate_limits where key like 'search:%'`)
    expect(counters).toEqual([{ key: 'search:recent' }])
  })

  test('the template cannot be given an end, so clean-up can never take it', async () => {
    const ended = database.db.execute(sql`update sandboxes set expires_at = now() - interval '1 day' where is_template`)
    await expect(ended).rejects.toMatchObject({ cause: { constraint: 'sandboxes_only_the_template_never_expires' } })
    expect(await removeExpired(database.db)).toEqual({ sandboxes: 0, counters: 0 })
    expect(await counts(templateId)).toEqual(seeded)
  })

  test('making, changing, expiring and removing sandboxes leaves every row of the template as it was', async () => {
    const template = () =>
      Promise.all(
        ['sandboxes', ...Object.keys(copied)].map((table) => {
          const key = sql.identifier(table === 'sandboxes' ? 'id' : 'sandbox_id')
          return rows(sql`select to_jsonb(each) as kept from ${sql.identifier(table)} each where ${key} = ${templateId} order by id`)
        }),
      )
    const before = await template()
    const [one, other] = [await open(), await open()]
    await database.db.update(products).set({ stock: 0, title: 'Đã đổi' }).where(eq(products.sandboxId, one.id))
    await expire(one.id)
    await removeExpired(database.db)
    await expire(other.id)
    await open()
    expect(before.flat()).toHaveLength(1 + Object.values(seeded).reduce((sum, held) => sum + held))
    expect(await template()).toEqual(before)
  })

  test('making a sandbox removes the expired ones first', async () => {
    const old = await open()
    await expire(old.id)
    const made = await open()
    expect(await alive()).toEqual([made.id])
  })

  test('a sixth sandbox from one address within the hour is refused, and another address still gets one', async () => {
    for (let made = 1; made <= limits.sandboxPerAddress.max; made++) await open('203.0.113.200')
    expect(await createSandbox('203.0.113.200', database.db)).toEqual({ refused: 'address' })
    expect(await createSandbox('::ffff:203.0.113.200', database.db)).toEqual({ refused: 'address' })
    await open('203.0.113.201')
    expect(await alive()).toHaveLength(limits.sandboxPerAddress.max + 1)
  })

  test('five made and ended within the hour leave no sixth for that address, whose places are all free', async () => {
    for (let made = 1; made <= limits.sandboxPerAddress.max; made++) await expire((await open('203.0.113.200')).id)
    expect(await createSandbox('203.0.113.200', database.db)).toEqual({ refused: 'address' })
    await open('203.0.113.201')
  })

  test('an address holds at most five places at once, however many hours pass, and gets one back when one of its sandboxes ends', async () => {
    const held = []
    for (let made = 1; made <= sandboxesAlivePerAddress; made++) held.push(await open('2001:db8:1:2::1'))
    await database.db.execute(sql`delete from rate_limits`)
    expect(await createSandbox('2001:db8:1:2::1', database.db)).toEqual({ refused: 'address' })
    expect(await createSandbox('2001:db8:1:ffff::9', database.db)).toEqual({ refused: 'address' })
    await open('2001:db8:2::1')
    await expire(held[0].id)
    await open('2001:db8:1:3::1')
    expect(await alive()).toHaveLength(sandboxesAlivePerAddress + 1)
  })

  test('an attempt that is refused spends none of the address\'s five and none of the hour\'s 120', async () => {
    await database.db.execute(sql`insert into sandboxes (expires_at) select now() + interval '1 hour' from generate_series(1, ${sandboxesAlive}::int)`)
    expect(await createSandbox('203.0.113.9', database.db)).toEqual({ refused: 'full' })
    expect(await rows(sql`select key from rate_limits`)).toEqual([])
  })

  test('sandbox 121 of the hour is refused whoever asks, and an address over its own limit does not use up the hour', async () => {
    for (let asked = 1; asked <= limits.sandboxPerAddress.max + 3; asked++) await createSandbox('203.0.113.200', database.db)
    const counted = sql`select count from rate_limits where key = 'sandboxOverall:everyone'`
    expect(await rows(counted)).toEqual([{ count: limits.sandboxPerAddress.max }])
    await database.db.execute(sql`update rate_limits set count = ${limits.sandboxOverall.max - 1} where key = 'sandboxOverall:everyone'`)
    await open('203.0.113.201')
    expect(await createSandbox('203.0.113.202', database.db)).toEqual({ refused: 'hour' })
    expect(await rows(counted)).toEqual([{ count: limits.sandboxOverall.max }])
    expect(await rows(sql`select 1 from rate_limits where key = ${`sandboxPerAddress:${addressKey('203.0.113.202')}`}`)).toEqual([])
    expect(await alive()).toHaveLength(limits.sandboxPerAddress.max + 1)
  })

  test('the demo is full at 400 alive, two visitors racing for the last place get one, and a place comes back when one expires', async () => {
    await database.db.execute(sql`insert into sandboxes (expires_at) select now() + interval '1 hour' from generate_series(1, ${sandboxesAlive - 1}::int)`)
    const answers = await Promise.all([createSandbox('203.0.113.1', database.db), createSandbox('203.0.113.2', database.db)])
    expect(answers.filter((answer) => 'id' in answer)).toHaveLength(1)
    expect(answers).toContainEqual({ refused: 'full' })
    expect(await createSandbox('203.0.113.3', database.db)).toEqual({ refused: 'full' })
    expect(await alive()).toHaveLength(sandboxesAlive)
    await expire((await alive())[0])
    await open('203.0.113.3')
    expect(await alive()).toHaveLength(sandboxesAlive)
  })

  test('the address is stored nowhere, only its keyed hash', async () => {
    const made = await open('203.0.113.77')
    const stored = JSON.stringify(await rows(sql`select to_jsonb(s) as row from sandboxes s union all select to_jsonb(r) from rate_limits r`))
    expect(stored).toContain(made.id)
    expect(stored).toContain(addressKey('203.0.113.77'))
    expect(stored).not.toContain('203.0.113')
  })

  test('no sandbox is made without IP_HASH_SECRET, and none without a template', async () => {
    vi.stubEnv('IP_HASH_SECRET', undefined)
    await expect(createSandbox('203.0.113.1', database.db)).rejects.toThrow('IP_HASH_SECRET is not set')
    vi.stubEnv('IP_HASH_SECRET', 's'.repeat(40))
    const bare = await migratedDatabase()
    try {
      await expect(createSandbox('203.0.113.1', bare.db)).rejects.toThrow('the template is not in the database')
      expect((await bare.db.execute(sql`select 1 from sandboxes`)).rows).toEqual([])
    } finally {
      await bare.close()
    }
    expect(await alive()).toEqual([])
  })
})

describe.skipIf(noDatabase)('what one sandbox costs, measured in a database of its own', () => {
  test('rows, bytes and time for one sandbox, and 400 alive stay far under the free gigabyte', { timeout: 300_000 }, async () => {
    vi.stubEnv('IP_HASH_SECRET', 's'.repeat(40))
    const database = await migratedDatabase()
    const one = async (query: ReturnType<typeof sql>) => (await database.db.execute(query)).rows[0]
    const bytes = async () => Number((await one(sql`select pg_database_size(current_database()) as bytes`)).bytes)
    const written = async (since: unknown) => Number((await one(sql`select pg_wal_lsn_diff(pg_current_wal_lsn(), ${since}::pg_lsn) as bytes`)).bytes)
    const position = async () => (await one(sql`select pg_current_wal_lsn()::text as at`)).at
    const median = (times: number[]) => Math.round(times.toSorted((a, b) => a - b)[Math.floor(times.length / 2)])
    try {
      await writeTemplate(database.url)
      const made = 40
      const [before, start] = [await bytes(), await position()]
      const took: number[] = []
      for (let visitor = 1; visitor <= made; visitor++) {
        const started = performance.now()
        expect(await createSandbox(`198.51.100.${visitor}`, database.db)).toHaveProperty('id')
        took.push(performance.now() - started)
      }
      const [after, walToMake, middle] = [await bytes(), await written(start), await position()]
      const { rows } = await one(sql`
        select 1 + (select count(*) from users where sandbox_id = s.id) + (select count(*) from shops where sandbox_id = s.id)
          + (select count(*) from categories where sandbox_id = s.id) + (select count(*) from products where sandbox_id = s.id)
          + (select count(*) from product_images where sandbox_id = s.id) + (select count(*) from addresses where sandbox_id = s.id)
          + (select count(*) from wallet_entries where sandbox_id = s.id) + (select count(*) from vouchers where sandbox_id = s.id)
          + (select count(*) from checkouts where sandbox_id = s.id) + (select count(*) from orders where sandbox_id = s.id) + (select count(*) from order_items where sandbox_id = s.id)
          + (select count(*) from order_events where sandbox_id = s.id) + (select count(*) from reviews where sandbox_id = s.id) + (select count(*) from audit_log where sandbox_id = s.id) as rows
        from sandboxes s where not is_template limit 1`)
      await database.db.execute(sql`update sandboxes set expires_at = now() - interval '1 second' where not is_template`)
      const started = performance.now()
      expect(await removeExpired(database.db)).toMatchObject({ sandboxes: made })
      const measured = {
        sandboxes: made,
        rowsEach: Number(rows),
        bytesEach: Math.round((after - before) / made),
        megabytesAt400Alive: Math.round(((after - before) / made) * sandboxesAlive / 1024 / 1024),
        msToMakeOneMedian: median(took),
        msToMakeOneSlowest: Math.round(Math.max(...took)),
        msToRemoveEach: Math.round((performance.now() - started) / made),
        walBytesToMakeEach: Math.round(walToMake / made),
        walBytesToRemoveEach: Math.round((await written(middle)) / made),
      }
      console.log(`sandbox cost (the wal figures count the whole server, so they hold only when this file runs alone): ${JSON.stringify(measured)}`)
      expect(measured.rowsEach).toBe(1 + Object.values(seeded).reduce((sum, held) => sum + held))
      expect(measured.bytesEach * sandboxesAlive).toBeLessThan(100 * 1024 * 1024)
    } finally {
      vi.unstubAllEnvs()
      await database.close()
    }
  })

  test('a sandbox at every bound at once: its seller\'s shop full of the longest products the rules take, every shop that may be opened open and selling one, all of them approved; every checkout it may place, each a cart of as many different products as a cart may hold, one from each shop, sent to the longest address and paid from the wallet; every rating it may write; every other order cancelled by its seller with the longest reason; and every admin action it may take. As many of those as may be alive, with the ended ones not yet removed, leave a tenth of the free gigabyte free though no row version any of them ever wrote is reclaimed', { timeout: 900_000 }, async () => {
    vi.stubEnv('IP_HASH_SECRET', 's'.repeat(40))
    const database = await migratedDatabase()
    const one = async (query: ReturnType<typeof sql>) => (await database.db.execute(query)).rows[0]
    const all = async <Row>(query: ReturnType<typeof sql>) => (await database.db.execute(query)).rows as Row[]
    const bytes = async () => Number((await one(sql`select sum(pg_total_relation_size(held.oid)) as bytes from pg_class held join pg_namespace space on space.oid = held.relnamespace where space.nspname = 'public' and held.relkind = 'r'`)).bytes)
    const quiet = () => database.db.execute(sql`delete from rate_limits`)
    const threeBytesEach = (letters: number) => Array.from({ length: letters }, () => String.fromCodePoint(0x4e00 + randomInt(0x5000))).join('')
    const address = { recipient: 'ầ'.repeat(60), phone: '01 2 3 4 5 6 7 8 9 0', line: 'ầ'.repeat(200), province: 'TP. Hồ Chí Minh' }
    const aShop = () => ({ name: threeBytesEach(longest.shopName), description: threeBytesEach(longest.shopDescription), province: 'TP. Hồ Chí Minh', picture: 'non-la' })
    const photos = library.slice(0, photosPerProduct).map((each) => each.photo)
    const aProduct = () => ({ title: threeBytesEach(longest.title), description: threeBytesEach(longest.description), category: 'thu-cong', priceVnd: 1_000, dealPriceVnd: 999, stock: 9_999, photos })
    const keptFromBeingReclaimed = new Client({ connectionString: database.url })
    await keptFromBeingReclaimed.connect()
    try {
      await keptFromBeingReclaimed.query('begin isolation level repeatable read')
      await keptFromBeingReclaimed.query('select 1')
      await database.db.execute(sql.raw(`do $$ declare held record; begin for held in select tablename from pg_tables where schemaname = 'public' loop execute format('alter table %I set (autovacuum_enabled = false)', held.tablename); end loop; end $$`))
      await writeTemplate(database.url)
      const empty = await bytes()
      const { session } = await enterAs(undefined, 'buyer', '198.51.100.1', database.db)
      const buyer = session && (await readVisitor(session.tokenHash, database.db))?.actor
      if (!buyer) throw new Error('no sandbox for the test')
      const mine = sql`sandbox_id = ${buyer.sandboxId}`
      const as = (userId: string, role: Actor['role']): Actor => ({ sandboxId: buyer.sandboxId, userId, role, shopId: null })
      const [seller, admin] = [as(template.users[1].id, 'seller'), as(template.users[2].id, 'admin')]
      await database.db.transaction(async (tx) => {
        await tx.execute(sql`update users set wallet_vnd = 2000000000 where ${mine} and id = ${buyer.userId}`)
        await tx.execute(sql`insert into wallet_entries (sandbox_id, user_id, amount_vnd, reason) values (${buyer.sandboxId}, ${buyer.userId}, 1998000000, 'seed')`)
      })
      const fresh = await bytes()
      expect(await saveShop(seller, aShop(), database.db)).toHaveProperty('shop')
      for (let held = 12; held < productsPerShop; held++) expect(await createProduct(seller, aProduct(), database.db)).toHaveProperty('status', 'pending')
      const asking = await all<{ id: string }>(sql`insert into users (sandbox_id, email, display_name, role) select ${buyer.sandboxId}::uuid, 'mo' || n || '@chomay.example', 'Người mở ' || n, 'buyer' from generate_series(1, ${shopsPerSandbox - 6}::int) n returning id`)
      await quiet()
      for (const { id } of asking) {
        const opened = await openShop(as(id, 'buyer'), aShop(), database.db)
        expect(await moveShop(admin, { shop: opened.shop, to: 'active' }, database.db)).toHaveProperty('status', 'active')
        for (let held = 0; held < productsPerShop; held++) {
          if (held % limits.seller.max === 0) await quiet()
          expect(await createProduct(as(id, 'seller'), aProduct(), database.db)).toHaveProperty('status', 'pending')
        }
      }
      await quiet()
      await database.db.execute(sql`insert into uploads (sandbox_id, owner_id, place, pathname, bytes, width, height) select ${buyer.sandboxId}::uuid, ${seller.userId}, place, ${buyer.sandboxId} || '/' || gen_random_uuid() || '.webp', 500000, 1200, 1200 from generate_series(1, ${uploadsPerSandbox}::int) place`)
      for (const { slug } of await all<{ slug: string }>(sql`select distinct on (shop_id) slug from products where ${mine} and status = 'pending' and id not in (select id from products where sandbox_id = ${templateId}) order by shop_id, id`)) {
        const seen = (await readForReview(admin, { product: slug }, database.db)).product?.seen
        expect(await moveProduct(admin, { product: slug, to: 'active', seen }, database.db)).toHaveProperty('status', 'active')
      }
      const selling = await bytes()
      const [{ listed }] = await all<{ listed: number }>(sql`select count(*)::int as listed from products where ${mine}`)
      const [{ whole }] = await all<{ whole: number }>(sql`update products set stock = 9999 where ${mine} and status = 'active' returning (select count(*)::int * 9999 from products where ${mine} and status = 'active') as whole`)
      const sellers = new Map((await all<{ slug: string; owner_id: string }>(sql`select slug, owner_id from shops where ${mine}`)).map((shop) => [shop.slug, as(shop.owner_id, 'seller')]))
      const heaviestOfEachShop = sql`
        insert into cart_items (sandbox_id, user_id, product_id, quantity)
        select sandbox_id, ${buyer.userId}, id, 1 from (
          select distinct on (p.shop_id) p.sandbox_id, p.id, octet_length(p.title) + octet_length(p.description) as weight
          from products p join shops s on s.sandbox_id = p.sandbox_id and s.id = p.shop_id
          where p.sandbox_id = ${buyer.sandboxId} and p.status = 'active' and s.status = 'active' order by p.shop_id, weight desc) heaviest
        order by weight desc limit ${cartLines}::int`
      const toRate = Math.ceil(reviewsPerSandbox / Math.min(cartLines, shopsPerSandbox))
      let [rated, delivered] = [0, 0]
      const [orderPath, adminSpend] = [process.env.WORST_ORDERS ?? 'P2', process.env.WORST_ADMIN ?? 'reject']
      let adminLeft = adminActionsPerSandbox - (await all<{ written: number }>(sql`select count(*)::int as written from audit_log where ${mine} and id not in (select id from audit_log where sandbox_id = ${templateId})`))[0].written
      for (let placed = 1; placed <= checkoutsPerSandbox; placed++) {
        await quiet()
        await database.db.execute(heaviestOfEachShop)
        const { checkout } = await placeOrder(buyer, { key: randomUUID(), payment: 'wallet', address, code: placed === 1 ? 'TET7' : undefined }, database.db)
        expect(checkout, `checkout ${placed}`).toBeDefined()
        for (const { id, shop, items } of (await readOrders(buyer, { checkout: checkout?.id }, database.db)).orders) {
          await quiet()
          if (placed > toRate && orderPath !== 'P4') {
            const byAdmin = orderPath === 'P3' && adminLeft > 0
            if (orderPath !== 'P1') expect(await moveOrder(sellers.get(shop), { id, to: 'confirmed' }, database.db)).toEqual({ moved: 'confirmed' })
            if (byAdmin) expect(await moveOrder(sellers.get(shop), { id, to: 'shipping' }, database.db)).toEqual({ moved: 'shipping' })
            expect(await moveOrder(byAdmin ? admin : sellers.get(shop), { id, to: 'cancelled', reason: threeBytesEach(longestReason) }, database.db)).toEqual({ moved: 'cancelled' })
            if (byAdmin) adminLeft--
            continue
          }
          for (const to of ['confirmed', 'shipping', 'delivered']) expect(await moveOrder(sellers.get(shop), { id, to }, database.db)).toEqual({ moved: to })
          delivered += items.length
          for (const item of items.slice(0, reviewsPerSandbox - rated)) expect(await writeReview(buyer, { item: item.id, rating: 5, body: threeBytesEach(longestReview) }, database.db), String(++rated)).toHaveProperty('product')
        }
      }
      await database.db.execute(heaviestOfEachShop)
      expect(await placeOrder(buyer, { key: randomUUID(), payment: 'cod', address }, database.db)).toEqual({ refused: 'spent' })
      const { rows: held } = await one(sql`
        select (select count(*) from checkouts where ${mine}) + (select count(*) from orders where ${mine}) + (select count(*) from order_items where ${mine})
          + (select count(*) from order_events where ${mine}) + (select count(*) from wallet_entries where ${mine}) + (select count(*) from voucher_redemptions where ${mine}) + (select count(*) from reviews where ${mine})
          - ${copied.checkouts + copied.orders + copied.order_items + copied.order_events + copied.reviews}::int as rows`)
      const [{ kept }] = await all<{ kept: number }>(sql`select coalesce(sum(o.total_vnd), 0)::int as kept from orders o join checkouts c on c.sandbox_id = o.sandbox_id and c.id = o.checkout_id where o.sandbox_id = ${buyer.sandboxId} and o.status = 'delivered' and c.payment_method = 'wallet'`)
      const [{ wallet_vnd: wallet }, { left: stock }] = [await one(sql`select wallet_vnd from users where ${mine} and id = ${buyer.userId}`), await one(sql`select sum(stock)::int - ${whole}::int as left from products where ${mine} and status = 'active'`)]
      const ordered = await bytes()
      const [{ written }] = await all<{ written: number }>(sql`select count(*)::int as written from audit_log where ${mine} and id not in (select id from audit_log where sandbox_id = ${templateId})`)
      const spent: unknown[] = []
      const reasoned = () => threeBytesEach(longestDetail)
      if (adminSpend === 'suspend') {
        const registered = await all<{ id: string }>(sql`insert into users (sandbox_id, email, display_name, role) select ${buyer.sandboxId}::uuid, 'khoa' || n || '@chomay.example', 'Người bị khóa ' || n, 'buyer' from generate_series(1, ${adminActionsPerSandbox - written + 1}::int) n returning id`)
        for (const { id } of registered) {
          if (spent.length % limits.admin.max === 0) await quiet()
          spent.push(await suspendUser(admin, { user: id, reason: reasoned() }, database.db))
        }
      }
      if (adminSpend === 'shops') {
        const [{ slug }] = await all<{ slug: string }>(sql`select slug from shops where ${mine} and owner_id = ${seller.userId}`)
        for (let done = 0; done < adminActionsPerSandbox - written + 1; done++) {
          if (done % limits.admin.max === 0) await quiet()
          spent.push(await moveShop(admin, done % 2 === 0 ? { shop: slug, to: 'suspended', reason: reasoned() } : { shop: slug, to: 'active' }, database.db))
        }
      }
      if (adminSpend === 'market') {
        for (let made = 8; made < categoriesPerSandbox; made++) spent.push(await changeCategory(admin, { do: 'create', name: threeBytesEach(longestCategoryName) }, database.db))
        await quiet()
        for (let made = 5; made < vouchersPerSandbox; made++) spent.push(await changeVoucher(admin, { do: 'create', code: `MA${made}${'X'.repeat(16)}`, kind: 'percent', value: 100, maxDiscountVnd: mostVnd, minSpendVnd: mostVnd, usageLimit: 100_000, starts: '2026-01-01', ends: '2036-01-01' }, database.db))
      }
      if (adminSpend === 'hide') {
        for (const { id } of await all<{ id: string }>(sql`select id from reviews where ${mine} and status = 'visible' and id not in (select id from reviews where sandbox_id = ${templateId}) limit ${adminActionsPerSandbox - written}::int`)) spent.push(await hideReview(admin, { review: id, reason: reasoned() }, database.db))
        await quiet()
      }
      if (adminSpend !== 'suspend' && adminSpend !== 'shops') {
        const judged = await all<{ slug: string }>(sql`select slug from products where ${mine} and status in ('pending', 'active') order by status = 'pending' desc, octet_length(title) + octet_length(description) desc, id limit ${adminActionsPerSandbox - written + 1 - spent.length}::int`)
        for (const { slug } of judged) {
          if (spent.length % limits.admin.max === 0) await quiet()
          const seen = (await readForReview(admin, { product: slug }, database.db)).product?.seen
          spent.push(await moveProduct(admin, { product: slug, to: 'rejected', reason: reasoned(), seen }, database.db))
        }
      }
      expect(spent.slice(0, -1).filter((answer) => (answer as { refused?: string }).refused), 'every admin action a sandbox may take').toEqual([])
      expect(spent.at(-1)).toEqual({ refused: 'spent' })
      const atItsBound = (await bytes()) - empty
      const aliveAndEnded = sandboxesAlive + limits.sandboxOverall.max
      const megabytesFor = (sandboxes: number) => Math.round((atItsBound * sandboxes) / 1_000_000)
      const measured = { orderPath, adminSpend, checkouts: checkoutsPerSandbox, linesInACart: Math.min(cartLines, shopsPerSandbox), ratings: rated, adminActions: adminActionsPerSandbox, rowsOfOrders: Number(held), bytesOfANewSandbox: fresh - empty, bytesItsShopsAdd: selling - fresh, bytesOfItsOrders: ordered - selling, bytesOfTheRestOfItsAuditLog: atItsBound - (ordered - empty), bytesAtItsBound: atItsBound }
      const megabytes = { alive: megabytesFor(sandboxesAlive), withTheEndedNotYetRemoved: megabytesFor(aliveAndEnded) }
      console.log(`sandbox at its bound: ${JSON.stringify({ ...measured, productsOfItsShops: Number(listed), sandboxes: aliveAndEnded, megabytes, ofTheFreeGigabyte: `${Math.round(megabytes.withTheEndedNotYetRemoved / 10)} %` })}`)
      expect([wallet, stock, rated]).toEqual([2_000_000_000 - Number(kept), -delivered, reviewsPerSandbox])
      expect(megabytes.withTheEndedNotYetRemoved, 'megabytes of a million bytes, against the 1.000 of the free gigabyte: a tenth of it stays free even when the database reclaims nothing').toBeLessThan(900)
    } finally {
      vi.unstubAllEnvs()
      await keptFromBeingReclaimed.end()
      await database.close()
    }
  })
})
