import { randomUUID } from 'node:crypto'
import { readdirSync, readFileSync } from 'node:fs'
import { sql, type SQL } from 'drizzle-orm'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test, vi } from 'vitest'
import { writeTemplate } from '../../../seed/run.mjs'
import { template, templateId } from '../../../seed/template.mjs'
import { hashPassword } from '../auth/passwords'
import { issueToken } from '../auth/session'
import { everyFunctionIn, migratedDatabase, noDatabase } from '../db/testing'
import { readAddress } from './address'
import { readAudit } from './audit'
import { addToCart, readCart, removeFromCart, setQuantity } from './cart'
import { changeCategory, readCategories } from './categories'
import { placeOrder, readCheckout } from './checkout'
import { cancelOrder, countShopOrders, moveOrder, readAllOrders, readOrder, readOrders, readShopOrder, readShopOrders } from './orders'
import { hideReview, readRatings, writeReview } from './reviews'
import { createProduct, deleteProduct, moveProduct, readForReview, readProduct, readProducts, readQueue, saveProduct, showOrHide } from './products'
import { createSandbox } from './sandbox'
import { countWaiting, moveShop, openShop, readShop, readShops, saveShop } from './shops'
import { attemptUpload, claimUpload, readUpload, settleUpload } from './uploads'
import { enterAs, reactivateUser, readUsers, readVisitor, register, signIn, signOut, startOver, suspendUser } from './users'
import { changeVoucher, readAllVouchers, readVouchers } from './vouchers'
import { readWallet } from './wallet'

vi.mock('../auth/passwords', async (original) => {
  const real = await original<typeof import('../auth/passwords')>()
  return { ...real, hashPassword: (password: string) => real.hashPassword(password, { N: 1_024, r: 8, p: 1 }) }
})

type Database = Awaited<ReturnType<typeof migratedDatabase>>['db']
type Row = { allowed: readonly Caller[]; call: (as: string | undefined, db: Database) => Promise<unknown>; done: (answer: never) => boolean }

const callers = ['nobody', 'buyerA', 'buyerB', 'sellerA', 'sellerB', 'adminA', 'adminElsewhere'] as const
type Caller = (typeof callers)[number]
const signedIn = callers.filter((caller) => caller !== 'nobody')
const ofSandboxA = signedIn.filter((caller) => caller !== 'adminElsewhere')
const address = '203.0.113.9'
const password = 'mật khẩu dài 12'
const session = (answer: { session?: unknown; refused?: unknown }) => Boolean(answer.session) && !answer.refused
const shoppers = ['buyerA', 'buyerB', 'sellerA', 'sellerB'] as const
const inEveryCart = 'luoc-go-thi-cong'
const actorOf = async (as: string | undefined, db: Database) => (as ? (await readVisitor(as, db))?.actor : undefined)
const kept = (answer: { quantity?: number; refused?: unknown }) => answer.quantity !== undefined && !answer.refused

const sentTo = { recipient: 'Người nhận', phone: '0123 456 789', line: '1 ngõ Chợ Mây', province: 'Huế' }
const anOrderOf = async (as: string | undefined, db: Database) => ({ id: (await readOrders(await actorOf(as, db), {}, db)).orders[0]?.id ?? randomUUID() })
const sellers = ['sellerA', 'sellerB'] as const
const ofSellerA = 'coc-su-soc-vang-300-ml'
const stall = { name: 'Sạp Mới', description: 'Một sạp nhỏ ở góc chợ.', province: 'Huế', picture: 'non-la' }
const basket = { title: 'Giỏ cói đi chợ', description: 'Giỏ cói đan tay.', category: 'thu-cong', priceVnd: 180_000, stock: 5, photos: ['gio-may'] }
const changed = (answer: { product?: string; shop?: string; refused?: unknown }) => Boolean(answer.product ?? answer.shop) && !answer.refused
const photoOfSellerA = async (db: Database, state: SQL) => ({ upload: (await db.execute<{ id: string }>(sql`select id from uploads where ${state} order by place limit 1`)).rows[0]?.id ?? randomUUID() })
const taken = (answer: { upload?: string; refused?: unknown }) => Boolean(answer.upload) && !answer.refused
const waitingInTheShopOfSellerA = { id: template.orders.find((order) => order.shop_id === template.shops[0].id && order.status === 'pending')?.id }
const leftForBuyerAToRate = template.order_items.find((item) => !template.reviews.some((review) => review.order_item_id === item.id) && template.orders.some((order) => order.id === item.order_id && order.status === 'delivered'))?.id
const admins = ['adminA', 'adminElsewhere'] as const
const [demoBuyer, suspendedInBoth] = [template.users[0].id, template.users[7].id]
const moved = (to: string) => (answer: { status?: string }) => answer.status === to
const asShownTo = async (as: string | undefined, db: Database) => (await readForReview(await actorOf(as, db), { product: ofSellerA }, db)).product?.seen ?? 'chưa xem'
const matrix: Record<string, Row> = {
  'users.readUsers': { allowed: admins, call: async (as, db) => readUsers(await actorOf(as, db), {}, db), done: (found: { users: unknown[] }) => found.users.length > 0 },
  'users.suspendUser': { allowed: admins, call: async (as, db) => suspendUser(await actorOf(as, db), { user: demoBuyer, reason: 'Thử khóa' }, db), done: moved('suspended') },
  'users.reactivateUser': { allowed: admins, call: async (as, db) => reactivateUser(await actorOf(as, db), { user: suspendedInBoth }, db), done: moved('active') },
  'products.readQueue': { allowed: admins, call: async (as, db) => readQueue(await actorOf(as, db), { status: 'active' }, db), done: (found: { products: unknown[] }) => found.products.length > 0 },
  'products.readForReview': { allowed: admins, call: async (as, db) => readForReview(await actorOf(as, db), { product: ofSellerA }, db), done: (found: { product?: unknown }) => Boolean(found.product) },
  'products.moveProduct': { allowed: admins, call: async (as, db) => moveProduct(await actorOf(as, db), { product: ofSellerA, to: 'rejected', reason: 'Thử gỡ', seen: await asShownTo(as, db) }, db), done: moved('rejected') },
  'shops.countWaiting': { allowed: admins, call: async (as, db) => countWaiting(await actorOf(as, db), db), done: (found: { products: number }) => found.products > 0 },
  'shops.readShops': { allowed: admins, call: async (as, db) => readShops(await actorOf(as, db), {}, db), done: (found: { shops: unknown[] }) => found.shops.length > 0 },
  'shops.moveShop': { allowed: admins, call: async (as, db) => moveShop(await actorOf(as, db), { shop: 'may-tre-la', to: 'suspended', reason: 'Thử đóng' }, db), done: moved('suspended') },
  'reviews.readRatings': { allowed: admins, call: async (as, db) => readRatings(await actorOf(as, db), {}, db), done: (found: { reviews: unknown[] }) => found.reviews.length > 0 },
  'reviews.hideReview': { allowed: admins, call: async (as, db) => hideReview(await actorOf(as, db), { review: template.reviews[0].id, reason: 'Thử ẩn' }, db), done: moved('hidden') },
  'audit.readAudit': { allowed: admins, call: async (as, db) => readAudit(await actorOf(as, db), {}, db), done: (found: { entries: unknown[] }) => found.entries.length > 0 },
  'orders.readShopOrders': { allowed: sellers, call: async (as, db) => readShopOrders(await actorOf(as, db), {}, db), done: (sold: { orders: unknown[] }) => sold.orders.length > 0 },
  'orders.countShopOrders': { allowed: sellers, call: async (as, db) => countShopOrders(await actorOf(as, db), db), done: (sold: { held: number }) => sold.held > 0 },
  'orders.readShopOrder': { allowed: ['sellerA'], call: async (as, db) => readShopOrder(await actorOf(as, db), waitingInTheShopOfSellerA, db), done: (found: { order?: unknown }) => Boolean(found.order) },
  'orders.moveOrder': {
    allowed: ['sellerA', ...admins],
    call: async (as, db) => {
      const actor = await actorOf(as, db)
      return moveOrder(actor, { ...waitingInTheShopOfSellerA, ...(actor?.role === 'admin' ? { to: 'cancelled', reason: 'Thử hủy' } : { to: 'confirmed' }) }, db)
    },
    done: (answer: { moved?: string }) => Boolean(answer.moved),
  },
  'orders.readAllOrders': { allowed: admins, call: async (as, db) => readAllOrders(await actorOf(as, db), {}, db), done: (found: { orders: unknown[] }) => found.orders.length > 0 },
  'categories.readCategories': { allowed: admins, call: async (as, db) => readCategories(await actorOf(as, db), db), done: (found: { categories: unknown[] }) => found.categories.length > 0 },
  'categories.changeCategory': { allowed: admins, call: async (as, db) => changeCategory(await actorOf(as, db), { do: 'rename', category: 'thu-cong', name: 'Thử đổi tên' }, db), done: (answer: { category?: string }) => Boolean(answer.category) },
  'vouchers.readAllVouchers': { allowed: admins, call: async (as, db) => readAllVouchers(await actorOf(as, db), db), done: (found: { vouchers: unknown[] }) => found.vouchers.length > 0 },
  'vouchers.changeVoucher': { allowed: admins, call: async (as, db) => changeVoucher(await actorOf(as, db), { do: 'disable', code: 'MAY10' }, db), done: (answer: { code?: string }) => Boolean(answer.code) },
  'reviews.writeReview': { allowed: ['buyerA'], call: async (as, db) => writeReview(await actorOf(as, db), { item: leftForBuyerAToRate, rating: 5 }, db), done: (answer: { product?: string }) => Boolean(answer.product) },
  'uploads.attemptUpload': { allowed: sellers, call: async (as, db) => attemptUpload(await actorOf(as, db), db), done: (answer: { refused?: unknown }) => !answer.refused },
  'uploads.claimUpload': { allowed: sellers, call: async (as, db) => claimUpload(await actorOf(as, db), db), done: taken },
  'uploads.settleUpload': { allowed: ['sellerA'], call: async (as, db) => settleUpload(await actorOf(as, db), { ...(await photoOfSellerA(db, sql`bytes is null`)), stored: { bytes: 9, width: 3, height: 3 } }, db), done: taken },
  'uploads.readUpload': { allowed: ofSandboxA, call: async (as, db) => readUpload(as && (await readVisitor(as, db))?.sandboxId, await photoOfSellerA(db, sql`bytes is not null`), db), done: (found: { pathname?: string } | undefined) => Boolean(found?.pathname) },
  'products.createProduct': { allowed: sellers, call: async (as, db) => createProduct(await actorOf(as, db), basket, db), done: changed },
  'products.readProducts': { allowed: sellers, call: async (as, db) => readProducts(await actorOf(as, db), {}, db), done: (mine: { products: unknown[] }) => mine.products.length > 0 },
  'products.readProduct': { allowed: ['sellerA'], call: async (as, db) => readProduct(await actorOf(as, db), { product: ofSellerA }, db), done: (found: { product?: unknown }) => Boolean(found.product) },
  'products.saveProduct': { allowed: ['sellerA'], call: async (as, db) => saveProduct(await actorOf(as, db), { ...basket, product: ofSellerA, stock: 3, stockSeen: 12 }, db), done: changed },
  'products.showOrHide': { allowed: ['sellerA'], call: async (as, db) => showOrHide(await actorOf(as, db), { product: ofSellerA, shown: false }, db), done: changed },
  'products.deleteProduct': { allowed: ['sellerA'], call: async (as, db) => deleteProduct(await actorOf(as, db), { product: ofSellerA }, db), done: changed },
  'shops.readShop': { allowed: sellers, call: async (as, db) => readShop(await actorOf(as, db), db), done: (mine: { shop?: unknown }) => Boolean(mine.shop) },
  'shops.saveShop': { allowed: sellers, call: async (as, db) => saveShop(await actorOf(as, db), stall, db), done: changed },
  'shops.openShop': { allowed: ['buyerA', 'buyerB'], call: async (as, db) => openShop(await actorOf(as, db), stall, db), done: changed },
  'address.readAddress': { allowed: shoppers, call: async (as, db) => readAddress(await actorOf(as, db), db), done: (saved: { address?: unknown }) => Boolean(saved.address) },
  'checkout.placeOrder': { allowed: shoppers, call: async (as, db) => placeOrder(await actorOf(as, db), { key: randomUUID(), payment: 'cod', address: sentTo }, db), done: (answer: { checkout?: unknown }) => Boolean(answer.checkout) },
  'checkout.readCheckout': { allowed: shoppers, call: async (as, db) => readCheckout(await actorOf(as, db), {}, db), done: (bill: { shops: unknown[] }) => bill.shops.length > 0 },
  'orders.readOrders': { allowed: shoppers, call: async (as, db) => readOrders(await actorOf(as, db), {}, db), done: (placed: { orders: unknown[] }) => placed.orders.length > 0 },
  'orders.readOrder': { allowed: shoppers, call: async (as, db) => readOrder(await actorOf(as, db), await anOrderOf(as, db), db), done: (found: { order?: unknown }) => Boolean(found.order) },
  'orders.cancelOrder': { allowed: shoppers, call: async (as, db) => cancelOrder(await actorOf(as, db), await anOrderOf(as, db), db), done: (answer: { cancelled?: string }) => Boolean(answer.cancelled) },
  'vouchers.readVouchers': { allowed: shoppers, call: async (as, db) => readVouchers(await actorOf(as, db), db), done: (usable: { vouchers: unknown[] }) => usable.vouchers.length > 0 },
  'wallet.readWallet': { allowed: shoppers, call: async (as, db) => readWallet(await actorOf(as, db), db), done: (wallet: { balanceVnd?: number }) => wallet.balanceVnd !== undefined },
  'cart.addToCart': { allowed: shoppers, call: async (as, db) => addToCart(await actorOf(as, db), { product: 'doi-vong-tay-cham-hoa-van', quantity: 2 }, db), done: kept },
  'cart.setQuantity': { allowed: shoppers, call: async (as, db) => setQuantity(await actorOf(as, db), { product: inEveryCart, quantity: 3 }, db), done: kept },
  'cart.removeFromCart': { allowed: shoppers, call: async (as, db) => removeFromCart(await actorOf(as, db), { product: inEveryCart }, db), done: kept },
  'cart.readCart': { allowed: shoppers, call: async (as, db) => readCart(await actorOf(as, db), db), done: (cart: { lines?: unknown[] }) => (cart.lines?.length ?? 0) > 0 },
  'users.readVisitor': { allowed: signedIn, call: async (as, db) => as && readVisitor(as, db), done: (seen: { actor?: unknown } | undefined) => Boolean(seen?.actor) },
  'users.enterAs': { allowed: callers, call: (as, db) => enterAs(as, 'seller', address, db), done: session },
  'users.register': { allowed: callers, call: (as, db) => register(as, { name: 'Mới', email: 'moi@chomay.example', password }, address, db), done: session },
  'users.signIn': { allowed: ofSandboxA, call: (as, db) => signIn(as, { email: 'b@chomay.example', password }, address, db), done: session },
  'users.signOut': { allowed: signedIn, call: (as, db) => signOut(as, db), done: session },
  'users.startOver': { allowed: signedIn, call: (as, db) => startOver(as, db), done: (removed: number) => removed === 1 },
}
const ofTheSessionAlone = ['users.enterAs', 'users.register', 'users.signIn', 'users.signOut', 'users.startOver']
const publicRead = 'it is a public read of one sandbox, tried from another sandbox in sandbox.test.ts'
const asksNothing = 'it asks the database nothing itself'
const notInTheMatrixBecause = {
  'audit.administering': asksNothing,
  'audit.record': 'it writes one line under the sandbox of the actor it is given, inside the transaction of an admin\'s change, each of which is a row here',
  'cart.shopping': asksNothing,
  'catalog.readCatalog': publicRead,
  'catalog.readHome': publicRead,
  'catalog.readWords': publicRead,
  'checkout.lockedBuyer': 'it locks the rows of the actor it is given inside the transaction of placeOrder or cancelOrder, which are rows here',
  'checkout.seenAs': asksNothing,
  'index.databaseAnswers': 'it asks for no row, and its route answers only to CRON_SECRET',
  'index.ownReviews': 'it is a public read of the sandbox it is given, through reviews.readReviews; a page hands it the sandbox of the session',
  'index.ownCatalog': 'it is a public read of the sandbox it is given, through catalog.readCatalog; a page hands it the sandbox of the session',
  'index.ownHome': 'it is a public read of the sandbox it is given, through catalog.readHome; a page hands it the sandbox of the session',
  'index.ownWords': 'it is a public read of the sandbox it is given, through catalog.readWords; a page hands it the sandbox of the session',
  'index.templateCatalog': 'it reads the template only and takes no caller',
  'index.templateCatalogWith': 'it reads the template only and takes no caller',
  'index.templateHome': 'it reads the template only and takes no caller',
  'index.templateReviews': 'it reads the template only and takes no caller',
  'index.templateReviewsWith': 'it reads the template only and takes no caller',
  'index.templateWords': 'it reads the template only and takes no caller',
  'index.templateWordsWith': 'it reads the template only and takes no caller',
  'limits.addressKey': asksNothing,
  'limits.giveBack': 'it counts in rate_limits, which belongs to no sandbox, and only uploads.claimUpload and uploads.settleUpload, which are rows here, call it',
  'limits.secretKey': asksNothing,
  'limits.withinLimit': 'it counts in rate_limits, which belongs to no sandbox, and no page or action calls it',
  'products.reviewedAs': asksNothing,
  'reviews.readReviews': publicRead,
  'sandbox.Refusal': asksNothing,
  'sandbox.createSandbox': 'it takes no caller and writes under an id it has just made; a visitor reaches it only through users.enterAs and users.register',
  'sandbox.removeExpired': 'it takes no caller; only the clean-up route, behind CRON_SECRET, and createSandbox call it',
  'sandbox.stillOpen': asksNothing,
  'sandbox.unlessRefused': asksNothing,
  'sandbox.writtenHere': asksNothing,
  'search.searchProducts': publicRead,
  'search.searchWithinLimit': publicRead,
  'shops.fieldsOf': asksNothing,
  'shops.line': asksNothing,
  'shops.selling': asksNothing,
  'shops.underANewSlug': 'it makes an address and hands it to the write it is given, inside openShop or createProduct, which are rows here',
  'uploads.pathnameOf': asksNothing,
  'uploads.removeQueuedFiles': 'it takes no caller: the sweep calls it for the clean-up route, behind CRON_SECRET, and after a start-over, and it names only files the database queued when their rows went',
  'uploads.unheldFiles': 'it takes no caller and answers with names it was given, never with a row',
  'vouchers.voucherFor': 'it reads one code in the sandbox of the actor it is given, for readCheckout and placeOrder, which are rows here',
}
type Handed = (as: string | undefined, db: Database, input: unknown) => Promise<unknown>
const by = (act: (actor: Awaited<ReturnType<typeof actorOf>>, input: unknown, db: Database) => Promise<unknown>): Handed => async (as, db, input) => act(await actorOf(as, db), input, db)
const handed: Record<string, Handed> = {
  'users.readUsers': by(readUsers),
  'users.suspendUser': by(suspendUser),
  'users.reactivateUser': by(reactivateUser),
  'products.readQueue': by(readQueue),
  'products.readForReview': by(readForReview),
  'products.moveProduct': by(moveProduct),
  'shops.readShops': by(readShops),
  'shops.moveShop': by(moveShop),
  'reviews.readRatings': by(readRatings),
  'reviews.hideReview': by(hideReview),
  'audit.readAudit': by(readAudit),
  'orders.readShopOrders': by(readShopOrders),
  'orders.readShopOrder': by(readShopOrder),
  'orders.moveOrder': by(moveOrder),
  'orders.readAllOrders': by(readAllOrders),
  'categories.changeCategory': by(changeCategory),
  'vouchers.changeVoucher': by(changeVoucher),
  'reviews.writeReview': by(writeReview),
  'uploads.settleUpload': by(settleUpload),
  'uploads.readUpload': async (as, db, input) => readUpload(as && (await readVisitor(as, db))?.sandboxId, input, db),
  'products.createProduct': by(createProduct),
  'products.readProducts': by(readProducts),
  'products.readProduct': by(readProduct),
  'products.saveProduct': by(saveProduct),
  'products.showOrHide': by(showOrHide),
  'products.deleteProduct': by(deleteProduct),
  'shops.saveShop': by(saveShop),
  'shops.openShop': by(openShop),
  'checkout.placeOrder': by(placeOrder),
  'checkout.readCheckout': by(readCheckout),
  'orders.readOrders': by(readOrders),
  'orders.readOrder': by(readOrder),
  'orders.cancelOrder': by(cancelOrder),
  'cart.addToCart': by(addToCart),
  'cart.setQuantity': by(setQuantity),
  'cart.removeFromCart': by(removeFromCart),
  'users.enterAs': (as, db, input) => enterAs(as, input, address, db),
  'users.register': (as, db, input) => register(as, input, address, db),
  'users.signIn': (as, db, input) => signIn(as, input, address, db),
}
const takesNothingBecause = {
  'shops.countWaiting': 'it takes the actor alone',
  'orders.countShopOrders': 'it takes the actor alone',
  'categories.readCategories': 'it takes the actor alone',
  'vouchers.readAllVouchers': 'it takes the actor alone',
  'uploads.attemptUpload': 'it takes the actor alone, and its route reads no byte of the body before it answers',
  'uploads.claimUpload': 'it takes the actor alone: the place and the id are made by the server',
  'shops.readShop': 'it takes the actor alone',
  'address.readAddress': 'it takes the actor alone',
  'vouchers.readVouchers': 'it takes the actor alone',
  'wallet.readWallet': 'it takes the actor alone',
  'cart.readCart': 'it takes the actor alone',
  'users.readVisitor': 'it takes the token of the cookie, which src/server/auth/session.ts has already held to its seal',
  'users.signOut': 'it takes the token of the cookie alone',
  'users.startOver': 'it takes the token of the cookie alone',
}
const long = 'x'.repeat(100_000)
const notWhatAnySchemaTakes: unknown[] = [
  undefined,
  null,
  7,
  'x',
  [],
  {},
  { product: 7, quantity: 'x', user: [], shop: {}, order: null, id: 7, item: true, review: 9, rating: 'x', to: 'x', do: 'x', code: 7, category: [], key: 'x', payment: 'x', address: 'x', upload: 'x', stored: 'x', email: 7, password: 7, name: 7, page: 'x', status: 7, slug: 7 },
  { product: long, user: long, shop: long, order: long, id: long, item: long, review: long, to: long, do: long, code: long, category: long, key: long, payment: long, upload: long, email: long, password: long, name: long, reason: long, title: long, description: long, page: long, status: long, slug: long, show: long, q: long },
  { __proto__: null, constructor: { prototype: { refused: undefined } }, product: "x' or '1'='1", order: "00000000-0000-4000-8000-000000000000' or true --", page: -1, status: '%' },
  'buyer; drop table users',
]
const changes = (name: string) => !/\.(read|count)[A-Z]/.test(name)
const countedElsewhereBecause = {
  'users.startOver': 'it removes the caller\'s own sandbox and can do so once; the next sandbox is counted when it is made',
  'uploads.settleUpload': 'it finishes a place that claimUpload took, and every claim is counted',
}
const source = new URL('../../', import.meta.url)

test('every function of the data layer is a row of the matrix, or is named with the reason it is not', { timeout: 60_000 }, async () => {
  const found = await everyFunctionIn(new URL('.', import.meta.url))
  expect(found).toEqual([...Object.keys(matrix), ...Object.keys(notInTheMatrixBecause)].toSorted())
})

test('only src/server/auth/actor.ts reads the cookie and the headers of a request, so getActor is the only way to learn who acts', () => {
  const scripts = readdirSync(source, { recursive: true, encoding: 'utf8' }).filter((file) => /(?<!\.test)\.[cm]?[jt]sx?$/.test(file))
  const written = (file: string) => readFileSync(new URL(file, source), 'utf8')
  const reading = scripts.filter((file) => /['"]next\/headers['"]/.test(written(file)))
  expect(reading).toEqual(['server/auth/actor.ts'])
  const fromTheRequestItself = /\.get\(\s*['"`]cookie['"`]\s*\)|\.cookies\b|\.headers\.cookie\b/i
  expect(scripts.filter((file) => fromTheRequestItself.test(written(file)))).toEqual([])
})

describe.skipIf(noDatabase)('each mutation and private read, called as each of seven callers', { timeout: 120_000 }, () => {
  let database: Awaited<ReturnType<typeof migratedDatabase>>
  let passwordHash: string
  const rows = async <Each>(query: SQL) => (await database.db.execute(query)).rows as Each[]

  async function world() {
    const [a, b] = [await createSandbox('203.0.113.1', database.db), await createSandbox('203.0.113.2', database.db)]
    if ('refused' in a || 'refused' in b) throw new Error('no sandbox for the test')
    await database.db.execute(sql`insert into users (sandbox_id, email, password_hash, display_name, role) values (${a.id}, 'b@chomay.example', ${passwordHash}, 'Người mua B', 'buyer')`)
    const fillEveryCart = () =>
      database.db.execute(sql`
        insert into cart_items (sandbox_id, user_id, product_id, quantity)
        select u.sandbox_id, u.id, p.id, 1 from users u join products p on p.sandbox_id = u.sandbox_id and p.slug = ${inEveryCart}
        where u.sandbox_id in (${a.id}, ${b.id}) on conflict do nothing`)
    await fillEveryCart()
    await database.db.execute(sql`update users set status = 'suspended' where sandbox_id in (${a.id}, ${b.id}) and id = ${suspendedInBoth}`)
    await database.db.execute(sql`
      insert into uploads (sandbox_id, owner_id, place, pathname, bytes, width, height)
      select u.sandbox_id, u.id, place, 'tep-' || place, stored, stored, stored from users u, (values (1, 9), (2, null)) as photo (place, stored)
      where u.sandbox_id = ${a.id} and u.is_demo and u.role = 'seller'`)
    const as = async (sandboxId: string, who: SQL) => {
      const { tokenHash } = issueToken(new Date(Date.now() + 3_600_000))
      await database.db.execute(sql`
        insert into sessions (token_hash, sandbox_id, user_id, expires_at)
        select ${tokenHash}::text, s.id, u.id, s.expires_at from sandboxes s join users u on u.sandbox_id = s.id and ${who} where s.id = ${sandboxId}`)
      return tokenHash
    }
    const demo = (role: string) => sql`u.is_demo and u.role::text = ${role}`
    const sessions: Record<Caller, string | undefined> = {
      nobody: undefined,
      buyerA: await as(a.id, demo('buyer')),
      buyerB: await as(a.id, sql`u.email = 'b@chomay.example'`),
      sellerA: await as(a.id, demo('seller')),
      sellerB: await as(a.id, sql`u.email = 'vuon@chomay.example'`),
      adminA: await as(a.id, demo('admin')),
      adminElsewhere: await as(b.id, demo('admin')),
    }
    for (const buying of [...shoppers.map((caller) => sessions[caller]), await as(b.id, demo('buyer'))])
      expect(await placeOrder(await actorOf(buying, database.db), { key: randomUUID(), payment: 'cod', address: sentTo }, database.db)).toHaveProperty('checkout')
    await fillEveryCart()
    return { a: a.id, b: b.id, sessions, home: (caller: Caller) => (caller === 'nobody' ? undefined : caller === 'adminElsewhere' ? b.id : a.id) }
  }

  async function everyRow() {
    const tables = await rows<{ name: string }>(sql`select table_name::text as name from information_schema.columns where table_schema = 'public' and column_name = 'sandbox_id'`)
    const held = tables.map(({ name }) => sql`select sandbox_id::text as sandbox, to_jsonb(each)::text as kept from ${sql.identifier(name)} each`)
    const all = await rows<{ sandbox: string; kept: string }>(sql`${sql.join(held, sql` union all `)} union all select id::text, to_jsonb(s)::text from sandboxes s order by 1, 2`)
    return Object.groupBy(all, (row) => row.sandbox)
  }

  beforeAll(async () => {
    database = await migratedDatabase()
    await writeTemplate(database.url)
    passwordHash = await hashPassword(password)
  }, 60_000)
  afterAll(() => database?.close())
  beforeEach(async () => {
    vi.stubEnv('IP_HASH_SECRET', 'a-secret-for-tests-only-0123456789')
    await database.db.execute(sql`delete from rate_limits`)
    await database.db.execute(sql`delete from sandboxes where not is_template`)
  })
  afterEach(() => void vi.unstubAllEnvs())

  const cells = Object.keys(matrix).flatMap((name) => callers.map((caller) => [name, caller, matrix[name].allowed.includes(caller) ? 'allowed' : 'refused'] as const))

  test.each(cells)('%s as %s is %s, changes or shows no row of a sandbox that is not the caller\'s, and is in the audit log if an admin changed anything by it', async (name, caller, cell) => {
    const { a, b, sessions, home } = await world()
    const lines = () => rows<{ sandbox: string; by: string }>(sql`select sandbox_id::text as sandbox, actor_id::text as by from audit_log where id not in (select id from audit_log where sandbox_id = ${templateId}) order by at, id`)
    const [before, logged] = [await everyRow(), await lines()]
    const answer = (await matrix[name].call(sessions[caller], database.db)) as { session?: { sandboxId: string }; sandboxId?: string } | number | undefined
    expect(matrix[name].done(answer as never) ? 'allowed' : 'refused').toBe(cell)
    const after = await everyRow()
    const changedAtHome = JSON.stringify(after[home(caller) ?? '']) !== JSON.stringify(before[home(caller) ?? ''])
    const audited = admins.some((admin) => admin === caller) && cell === 'allowed' && changedAtHome && !ofTheSessionAlone.includes(name)
    expect((await lines()).slice(logged.length), 'whatever an admin changes, but for the session they hold, writes one line of the audit log, as that admin, and nothing else writes any').toEqual(audited ? [{ sandbox: home(caller), by: (await actorOf(sessions[caller], database.db))?.userId }] : [])
    for (const sandbox of [a, b, templateId].filter((each) => each !== home(caller))) expect(after[sandbox], sandbox).toEqual(before[sandbox])
    const reached = typeof answer === 'object' ? (answer.session?.sandboxId ?? answer.sandboxId) : undefined
    expect([a, b, templateId].filter((each) => each !== home(caller))).not.toContain(reached)
  })

  const whoMay = (name: string) => matrix[name].allowed.find((caller) => caller !== 'nobody') ?? 'nobody'

  test('every row of the matrix is in the list of what it is handed, or is named with the reason it takes nothing a visitor typed', () => {
    expect([...Object.keys(handed), ...Object.keys(takesNothingBecause)].toSorted()).toEqual(Object.keys(matrix).toSorted())
  })

  test.each(Object.keys(handed))('%s, handed what its schema does not take, never fails and changes no row, and a mutation answers each time with a refusal', async (name) => {
    const { sessions } = await world()
    const before = await everyRow()
    for (const input of notWhatAnySchemaTakes) {
      const answer = (await handed[name](sessions[whoMay(name)], database.db, input)) as { refused?: unknown } | undefined
      if (changes(name)) expect(answer?.refused, `handed ${String(JSON.stringify(input)).slice(0, 80)}`).toBeTruthy()
    }
    expect(await everyRow()).toEqual(before)
  })

  test.each(Object.keys(matrix).filter(changes))('%s, with every counter of the limits spent, is refused and changes no row, unless it is named with the reason it has no counter of its own', async (name) => {
    const { sessions } = await world()
    await database.db.execute(sql`create or replace function spent() returns trigger language plpgsql as $$ begin new.count := new.count + 1000000; return new; end $$`)
    await database.db.execute(sql`create trigger every_counter_spent before insert or update on rate_limits for each row execute function spent()`)
    try {
      const before = await everyRow()
      const answer = await matrix[name].call(sessions[whoMay(name)], database.db)
      const counted = !(name in countedElsewhereBecause)
      expect(matrix[name].done(answer as never) ? 'allowed' : 'refused').toBe(counted ? 'refused' : 'allowed')
      if (counted) expect(await everyRow()).toEqual(before)
    } finally {
      await database.db.execute(sql`drop trigger every_counter_spent on rate_limits`)
    }
  })
})
