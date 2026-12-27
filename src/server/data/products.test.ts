import { randomUUID } from 'node:crypto'
import { sql } from 'drizzle-orm'
import { Client } from 'pg'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test, vi } from 'vitest'
import { writeTemplate } from '../../../seed/run.mjs'
import { template, templateId } from '../../../seed/template.mjs'
import { heldUntilAllWait, migratedDatabase, noDatabase, templateWithoutHistory } from '../db/testing'
import { addToCart } from './cart'
import { readCatalog } from './catalog'
import { placeOrder } from './checkout'
import { limits, mostInStock, productsPerShop } from './limits'
import { cancelOrder, readOrders } from './orders'
import { createProduct, deleteProduct, readProduct, readProducts, saveProduct, showOrHide } from './products'
import { searchProducts } from './search'
import { claimUpload, settleUpload } from './uploads'
import { enterAs, readVisitor, type Actor } from './users'

const hat = 'non-la-co-dan-tay'
const cup = 'coc-su-soc-vang-300-ml'
const tea = 'hong-tra-bao-loc-200-g'
const sentTo = { recipient: 'Người nhận', phone: '0123 456 789', line: '1 ngõ Chợ Mây', province: 'Huế' }
const basket = { title: 'Giỏ cói đi chợ', description: 'Giỏ cói đan tay, quai da, đựng vừa một buổi chợ.', category: 'thu-cong', priceVnd: 180_000, stock: 5, photos: ['gio-may', 'gui-may'] }

describe.skipIf(noDatabase)('a seller\'s products, in a database that holds the template', { timeout: 120_000 }, () => {
  let database: Awaited<ReturnType<typeof migratedDatabase>>
  let visitors = 0
  const rows = async <Row>(query: ReturnType<typeof sql>) => (await database.db.execute(query)).rows as Row[]
  const kept = (sandboxId: string, slug: string) =>
    rows<Record<string, unknown>>(sql`select p.*, (select array_agg(i.path order by i.position) from product_images i where i.sandbox_id = p.sandbox_id and i.product_id = p.id) as photos from products p where p.sandbox_id = ${sandboxId} and p.slug = ${slug}`).then(([row]) => row)
  const everyRowOf = (sandboxId: string) => rows(sql`select to_jsonb(p)::text as kept from products p where sandbox_id = ${sandboxId} union all select to_jsonb(i)::text from product_images i where sandbox_id = ${sandboxId} union all select to_jsonb(s)::text from shops s where sandbox_id = ${sandboxId} order by 1`)
  const listed = async (sandboxId: string) => (await readCatalog(database.db, sandboxId)).products.map((product) => product.slug)
  const create = (actor: Actor | undefined, changes: Record<string, unknown> = {}) => createProduct(actor, { ...basket, ...changes }, database.db)
  const set = (sandboxId: string, slug: string, change: ReturnType<typeof sql>) => database.db.execute(sql`update products set ${change} where sandbox_id = ${sandboxId} and slug = ${slug}`)

  async function enter(role = 'seller', address = `203.0.113.${++visitors}`): Promise<Actor> {
    const { session } = await enterAs(undefined, role, address, database.db)
    const actor = session && (await readVisitor(session.tokenHash, database.db))?.actor
    if (!actor) throw new Error('no sandbox for the test')
    return actor
  }
  async function as(sandboxId: string, who: ReturnType<typeof sql>): Promise<Actor> {
    const [user] = await rows<{ id: string; role: Actor['role']; shop: string | null }>(sql`select u.id, u.role, (select s.id from shops s where s.sandbox_id = u.sandbox_id and s.owner_id = u.id) as shop from users u where u.sandbox_id = ${sandboxId} and ${who}`)
    return { sandboxId, userId: user.id, role: user.role, shopId: user.shop }
  }
  async function form(actor: Actor, slug: string) {
    const found = await readProduct(actor, { product: slug }, database.db)
    if (!('product' in found) || !found.product) throw new Error(`no form for ${slug}: ${JSON.stringify(found)}`)
    const { title, description, category, priceVnd, dealPriceVnd, stock, photos } = found.product
    return { product: slug, title, description, category, priceVnd, dealPriceVnd, stock, stockSeen: stock, photos }
  }
  const save = async (actor: Actor, slug: string, changes: Record<string, unknown>) => saveProduct(actor, { ...(await form(actor, slug)), ...changes }, database.db)
  async function ordered(sandboxId: string, slug: string, quantity = 1) {
    const buyer = await as(sandboxId, sql`u.is_demo and u.role = 'buyer'`)
    expect(await addToCart(buyer, { product: slug, quantity }, database.db)).toEqual({ quantity })
    expect(await placeOrder(buyer, { key: randomUUID(), payment: 'cod', address: sentTo }, database.db)).toHaveProperty('checkout')
    return buyer
  }
  async function untilWaiting(asking: Client, held: number) {
    for (let asked = 0; asked < 400; asked++) {
      const waiting = await asking.query("select 1 from pg_stat_activity where datname = current_database() and wait_event_type = 'Lock'")
      if (waiting.rowCount === held) return
      await new Promise((resolve) => setTimeout(resolve, 25))
    }
    throw new Error('nothing waited for the lock')
  }
  async function whileAnotherHolds<Answer>(statement: string, values: unknown[], change: () => Promise<Answer>) {
    const other = new Client({ connectionString: database.url })
    await other.connect()
    try {
      await other.query('begin')
      await other.query(statement, values)
      const changing = change()
      await untilWaiting(other, 1)
      await other.query('commit')
      return await changing
    } finally {
      await other.end()
    }
  }

  beforeAll(async () => {
    database = await migratedDatabase()
    await writeTemplate(database.url, templateWithoutHistory)
  }, 60_000)
  afterAll(() => database?.close())
  beforeEach(async () => {
    vi.stubEnv('IP_HASH_SECRET', 'a-secret-for-tests-only-0123456789')
    await database.db.execute(sql`delete from rate_limits`)
    await database.db.execute(sql`delete from sandboxes where not is_template`)
  })
  afterEach(() => void vi.unstubAllEnvs())

  test('a seller creates a product: it waits for approval under an address made here, with photographs of the library, and is on no catalogue page, in no search and in no cart', async () => {
    const seller = await enter()
    const answer = await create(seller, { dealPriceVnd: 150_000 })
    expect(answer).toEqual({ product: expect.stringMatching(/^gio-coi-di-cho-[a-z0-9]{5}$/), status: 'pending' })
    const slug = answer.product ?? ''
    expect(await kept(seller.sandboxId, slug)).toMatchObject({ status: 'pending', title: basket.title, title_folded: 'gio coi di cho', title_en: null, price_vnd: 180_000, deal_price_vnd: 150_000, stock: 5, photos: ['gio-may', 'gui-may'], shop_id: seller.shopId })
    expect(await rows(sql`select kind, alt, width from product_images where sandbox_id = ${seller.sandboxId} and path = 'gui-may' and product_id <> (select id from products where sandbox_id = ${seller.sandboxId} and slug = 'gui-may-dan-hoa-van')`)).toEqual([{ kind: 'library', alt: expect.stringMatching(/\S/), width: 800 }])
    expect(await listed(seller.sandboxId)).not.toContain(slug)
    expect(await searchProducts(database.db, seller.sandboxId, 'gio coi')).not.toContain(slug)
    expect(await addToCart(await as(seller.sandboxId, sql`u.is_demo and u.role = 'buyer'`), { product: slug, quantity: 1 }, database.db)).toEqual({ refused: 'gone' })
    const mine = await readProducts(seller, {}, database.db)
    expect(mine.products[0]).toMatchObject({ slug, status: 'pending', photo: 'gio-may', stock: 5 })
    expect(mine.counts).toEqual({ active: 12, pending: 1 })
    expect((await readProducts(seller, { status: 'pending' }, database.db)).products.map((product) => product.slug)).toEqual([slug])
    expect(await rows(sql`select 1 from products where sandbox_id = ${templateId} and slug = ${slug}`)).toEqual([])
  })

  test('an address is never one the template uses, also when the same title is created again and again', async () => {
    const seller = await enter()
    const seeded = new Set([...template.products, ...template.shops].map((row) => row.slug))
    const made = []
    for (let again = 0; again < 4; again++) made.push((await create(seller, { title: 'Nón lá cọ đan tay' })).product ?? '')
    expect(new Set(made).size).toBe(4)
    for (const slug of made) expect([seeded.has(slug), /^non-la-co-dan-tay-[a-z0-9]{5}$/.test(slug)], slug).toEqual([false, true])
    expect((await create(seller, { title: '🎋🎋🎋' })).product).toMatch(/^moi-[a-z0-9]{5}$/)
    expect((await create(seller, { title: 'x'.repeat(80) })).product).toMatch(/^x{48}-[a-z0-9]{5}$/)
  })

  test('what a seller types is stored as one tidy line of plain text, whatever it holds, and is refused when it is empty or too long', async () => {
    const seller = await enter()
    const hostile = '  <img src=x onerror=alert(1)>\u202e \u200bNón\u0000 lá\n\n🎋  '
    const answer = await create(seller, { title: hostile, description: `${hostile} ${'chữ '.repeat(20)}` })
    expect(await kept(seller.sandboxId, answer.product ?? '')).toMatchObject({ title: '<img src=x onerror=alert(1)> Nón lá 🎋', title_folded: 'img src x onerror alert 1 non la', description: expect.stringMatching(/^<img src=x onerror=alert\(1\)> Nón lá 🎋 chữ/) })
    for (const [field, typed] of [['title', ''], ['title', ' \u200b\n'], ['title', 'x'.repeat(81)], ['description', ''], ['description', 'x'.repeat(501)], ['title', 7], ['title', null], ['description', ['a']], ['title', 'x'.repeat(100_000)]] as const)
      expect(await create(seller, { [field]: typed }), `${field}: ${JSON.stringify(typed).slice(0, 30)}`).toEqual({ refused: 'invalid', fields: [field] })
    expect((await readProducts(seller, {}, database.db)).counts.pending).toBe(1)
  })

  test.each([
    ['priceVnd', 0], ['priceVnd', -1], ['priceVnd', 1.5], ['priceVnd', 2_147_483_648], ['priceVnd', Number.NaN], ['priceVnd', '180000'], ['priceVnd', null],
    ['dealPriceVnd', 180_000], ['dealPriceVnd', 0], ['dealPriceVnd', 999_999_999], ['dealPriceVnd', 0.5], ['dealPriceVnd', '1'],
    ['stock', -1], ['stock', mostInStock + 1], ['stock', 1.5], ['stock', '5'],
    ['photos', []], ['photos', ['gio-may', 'gio-may']], ['photos', ['gio-may', 'gui-may', 'non-la', 'am-tra', 'coc-su']], ['photos', ['khong-co']], ['photos', ['https://evil.example/x.png']],
    ['photos', ['/catalog/gio-may-400.webp']], ['photos', ['../gio-may']], ['photos', 'gio-may'], ['photos', [{ photo: 'gio-may' }]],
    ['category', 'Thu-Cong'], ['category', "thu-cong' or 1=1 --"], ['category', 7],
  ] as const)('a new product whose %s is %j is refused, and so is that change to a product, with nothing written', async (field, typed) => {
    const seller = await enter()
    const before = await everyRowOf(seller.sandboxId)
    expect(await create(seller, { [field]: typed })).toEqual({ refused: 'invalid', fields: [field] })
    expect(await saveProduct(seller, { ...(await form(seller, cup)), [field]: typed }, database.db)).toEqual({ refused: 'invalid', fields: [field] })
    expect(await everyRowOf(seller.sandboxId)).toEqual(before)
  })

  test('a product takes a photograph its own seller uploaded and stored, kept under the product\'s title; another seller\'s, one not yet stored and an id that names none are refused at the photographs, and nothing is written', async () => {
    const seller = await enter()
    const other = await as(seller.sandboxId, sql`u.email = 'vuon@chomay.example'`)
    const storedBy = async (actor: Actor) => (await settleUpload(actor, { ...(await claimUpload(actor, database.db)), stored: { bytes: 9, width: 640, height: 480 } }, database.db)).upload ?? ''
    const [mine, theirs] = [await storedBy(seller), await storedBy(other)]
    const { upload: claimed } = await claimUpload(seller, database.db)
    const before = await everyRowOf(seller.sandboxId)
    for (const photos of [[theirs], ['gio-may', claimed], [randomUUID()], [mine, mine], [mine.toUpperCase()], ['gio-may', mine.toUpperCase()]]) expect(await create(seller, { photos }), String(photos)).toEqual({ refused: 'invalid', fields: ['photos'] })
    expect(await save(seller, cup, { photos: [theirs] })).toEqual({ refused: 'invalid', fields: ['photos'] })
    expect(await everyRowOf(seller.sandboxId)).toEqual(before)
    const made = await create(seller, { photos: [mine, 'gio-may'] })
    const images = () => rows(sql`select i.kind, i.path, i.width, i.height, i.alt from product_images i join products p on p.sandbox_id = i.sandbox_id and p.id = i.product_id where p.sandbox_id = ${seller.sandboxId} and p.slug = ${made.product} order by i.position`)
    expect(await images()).toEqual([{ kind: 'upload', path: mine, width: 640, height: 480, alt: basket.title }, { kind: 'library', path: 'gio-may', width: 800, height: 800, alt: 'Giỏ mây đan đựng đầy táo xanh trên bàn gỗ' }])
    const form = await readProduct(seller, { product: made.product }, database.db)
    expect([form.product?.photos, form.uploads, form.uploadsLeft]).toEqual([[mine, 'gio-may'], [mine], 3])
    expect((await readProduct(other, {}, database.db)).uploads).toEqual([theirs])
    expect((await readProducts(seller, {}, database.db)).products.find((each) => each.slug === made.product)?.photo).toBe(mine)
    expect(await save(seller, made.product ?? '', { title: 'Giỏ cói quai da' })).toMatchObject({ status: 'pending' })
    expect(await images()).toMatchObject([{ kind: 'upload', path: mine, alt: 'Giỏ cói quai da' }, { kind: 'library', path: 'gio-may' }])
  })

  test('a category the sandbox does not hold is refused by name, and a product named by anything but an address is not found', async () => {
    const seller = await enter()
    const before = await everyRowOf(seller.sandboxId)
    expect(await create(seller, { category: 'khong-co' })).toEqual({ refused: 'category' })
    expect(await save(seller, hat, { category: 'khong-co' })).toEqual({ refused: 'category' })
    for (const product of ['', 'Non-La', "non-la' or 1=1 --", '../non-la', 'a'.repeat(121), 7, null, [hat], '00000000-0000-4000-8000-000400000001', 'khong-co']) {
      const answers = [await readProduct(seller, { product }, database.db), await saveProduct(seller, { ...(await form(seller, hat)), product }, database.db), await showOrHide(seller, { product, shown: false }, database.db), await deleteProduct(seller, { product }, database.db)]
      expect(answers.every((answer) => 'refused' in answer && (answer.refused === 'invalid' || answer.refused === 'missing')), JSON.stringify([product, answers])).toBe(true)
    }
    expect(await everyRowOf(seller.sandboxId)).toEqual(before)
  })

  test('seller B cannot read, change, hide or delete a product of seller A, nor move its stock or its deal price: each is not found, and nothing changes', async () => {
    const sellerA = await enter()
    const sellerB = await as(sellerA.sandboxId, sql`u.email = 'vuon@chomay.example'`)
    const theForm = await form(sellerA, cup)
    const before = await everyRowOf(sellerA.sandboxId)
    expect(await readProduct(sellerB, { product: cup }, database.db)).toEqual({ categories: [], room: 0, uploads: [], uploadsLeft: 0, refused: 'missing' })
    expect(await saveProduct(sellerB, { ...theForm, stock: 0, dealPriceVnd: 1, title: 'Của B' }, database.db)).toEqual({ refused: 'missing' })
    expect(await showOrHide(sellerB, { product: cup, shown: false }, database.db)).toEqual({ refused: 'missing' })
    expect(await deleteProduct(sellerB, { product: cup }, database.db)).toEqual({ refused: 'missing' })
    expect((await readProducts(sellerB, {}, database.db)).products.map((product) => product.slug)).not.toContain(cup)
    expect((await readProducts(sellerB, {}, database.db)).products).toHaveLength(8)
    expect(await everyRowOf(sellerA.sandboxId)).toEqual(before)
    const theirs = await create(sellerB)
    expect(theirs.status).toBe('pending')
    expect(await kept(sellerA.sandboxId, theirs.product ?? ''), 'a product is created in the shop its creator owns, whichever shop the database finds first').toMatchObject({ shop_id: sellerB.shopId })
    expect((await readProducts(sellerA, {}, database.db)).counts).toEqual({ active: 12 })
  })

  test('nobody, a buyer, an admin, a seller who was suspended and a seller of another sandbox change nothing here', async () => {
    const seller = await enter()
    const elsewhere = await enter()
    const theForm = await form(seller, cup)
    const before = [await everyRowOf(seller.sandboxId), await everyRowOf(templateId)]
    const buyer = await as(seller.sandboxId, sql`u.is_demo and u.role = 'buyer'`)
    const admin = await as(seller.sandboxId, sql`u.is_demo and u.role = 'admin'`)
    for (const [actor, why] of [[undefined, 'nobody'], [buyer, 'role'], [admin, 'role'], [{ ...buyer, role: 'seller' }, 'missing'], [{ ...seller, sandboxId: templateId }, 'missing'], [{ ...seller, sandboxId: randomUUID() }, 'missing']] as const) {
      const answers = [await create(actor), await saveProduct(actor, { ...theForm, title: 'Đổi' }, database.db), await showOrHide(actor, { product: cup, shown: false }, database.db), await deleteProduct(actor, { product: cup }, database.db), await readProduct(actor, { product: cup }, database.db)]
      expect(answers.map((answer) => ('refused' in answer ? answer.refused : 'done')), why).toEqual(Array(5).fill(why))
      expect((await readProducts(actor, {}, database.db)).products, why).toEqual([])
    }
    await database.db.execute(sql`update users set status = 'suspended' where sandbox_id = ${seller.sandboxId} and id = ${seller.userId}`)
    expect([(await create(seller)).refused, (await saveProduct(seller, { ...theForm, stock: 0 }, database.db)).refused, (await deleteProduct(seller, { product: cup }, database.db)).refused]).toEqual(['missing', 'missing', 'missing'])
    expect([await everyRowOf(seller.sandboxId), await everyRowOf(templateId)]).toEqual(before)
    expect((await save(elsewhere, cup, { stock: 1, stockSeen: 12 })).status).toBe('active')
    expect((await kept(seller.sandboxId, cup)).stock).toBe(12)
    expect((await kept(elsewhere.sandboxId, cup)).stock).toBe(1)
  })

  test('a changed title, description, photograph or category sends a product on sale back to pending and off every page; a changed price, deal price or stock applies at once', async () => {
    const seller = await enter()
    expect(await save(seller, cup, { priceVnd: 105_000, dealPriceVnd: 75_000, stock: 3, stockSeen: 12 })).toEqual({ product: cup, status: 'active', sentIn: false })
    expect(await kept(seller.sandboxId, cup)).toMatchObject({ status: 'active', price_vnd: 105_000, deal_price_vnd: 75_000, stock: 3, title_en: expect.any(String) })
    expect((await readCatalog(database.db, seller.sandboxId)).products.find((product) => product.slug === cup)).toMatchObject({ priceVnd: 105_000, dealPriceVnd: 75_000, stock: 3 })
    expect(await save(seller, cup, { dealPriceVnd: null })).toEqual({ product: cup, status: 'active', sentIn: false })
    expect((await kept(seller.sandboxId, cup)).deal_price_vnd).toBeNull()
    const reviewed = { [cup]: { title: 'Cốc sứ sọc vàng mới' }, [hat]: { description: 'Nón đan mới.' }, 'gio-may-dan-co-quai': { photos: ['gio-may', 'non-la'] }, 'den-long-lua-hoi-an': { category: 'nha-cua' }, 'hop-tron-son-mai-do': { photos: ['hop-son-mai', 'hop-kham-trai'].toReversed() } }
    for (const [slug, change] of Object.entries(reviewed)) {
      expect(await save(seller, slug, change), slug).toEqual({ product: slug, status: 'pending', sentIn: true })
      expect(await listed(seller.sandboxId), slug).not.toContain(slug)
    }
    expect(await kept(seller.sandboxId, cup)).toMatchObject({ title: 'Cốc sứ sọc vàng mới', title_en: null, title_folded: 'coc su soc vang moi', description_en: expect.any(String) })
    expect(await kept(seller.sandboxId, hat)).toMatchObject({ description: 'Nón đan mới.', description_en: null, title_en: expect.any(String), title_folded: expect.stringContaining('hat') })
    expect(await searchProducts(database.db, seller.sandboxId, 'coc su soc vang')).toEqual([])
    expect(await listed(templateId)).toContain(cup)
    expect(await save(seller, cup, { priceVnd: 99_000 })).toEqual({ product: cup, status: 'pending', sentIn: false })
    expect(await showOrHide(seller, { product: cup, shown: true }, database.db)).toEqual({ refused: 'state' })
    expect((await readProducts(seller, {}, database.db)).counts).toEqual({ active: 7, pending: 5 })
  })

  test('a hidden product that is edited goes to pending, not back on sale; a rejected one is sent in again by a change to what was reviewed, and its reason is cleared', async () => {
    const seller = await enter()
    expect(await showOrHide(seller, { product: cup, shown: false }, database.db)).toEqual({ product: cup, status: 'hidden' })
    expect(await listed(seller.sandboxId)).not.toContain(cup)
    expect(await save(seller, cup, { priceVnd: 90_000, dealPriceVnd: null, stock: 20, stockSeen: 12 })).toEqual({ product: cup, status: 'hidden', sentIn: false })
    expect(await showOrHide(seller, { product: cup, shown: true }, database.db)).toEqual({ product: cup, status: 'active' })
    expect(await showOrHide(seller, { product: cup, shown: true }, database.db)).toEqual({ product: cup, status: 'active' })
    await showOrHide(seller, { product: cup, shown: false }, database.db)
    expect(await save(seller, cup, { description: 'Đổi lúc đang ẩn.' })).toEqual({ product: cup, status: 'pending', sentIn: true })
    expect(await showOrHide(seller, { product: cup, shown: true }, database.db)).toEqual({ refused: 'state' })
    expect(await showOrHide(seller, { product: cup, shown: false }, database.db)).toEqual({ refused: 'state' })
    await set(seller.sandboxId, hat, sql`status = 'rejected', rejection_reason = 'Ảnh mờ'`)
    expect(await save(seller, hat, { priceVnd: 90_000, stock: 1, stockSeen: 40 })).toEqual({ product: hat, status: 'rejected', sentIn: false })
    expect(await kept(seller.sandboxId, hat)).toMatchObject({ rejection_reason: 'Ảnh mờ', price_vnd: 90_000, stock: 1 })
    expect(await showOrHide(seller, { product: hat, shown: true }, database.db)).toEqual({ refused: 'state' })
    expect(await save(seller, hat, { photos: ['non-la', 'gio-may'] })).toEqual({ product: hat, status: 'pending', sentIn: true })
    expect(await kept(seller.sandboxId, hat)).toMatchObject({ status: 'pending', rejection_reason: null, photos: ['non-la', 'gio-may'] })
  })

  test('a product nobody ordered is deleted with its photographs and its cart lines; one with orders is hidden instead, stays hidden, and is refused while it waits', async () => {
    const seller = await enter()
    const buyer = await ordered(seller.sandboxId, cup, 2)
    expect(await addToCart(buyer, { product: hat, quantity: 1 }, database.db)).toEqual({ quantity: 1 })
    expect(await deleteProduct(seller, { product: hat }, database.db)).toEqual({ product: hat, deleted: true })
    expect(await rows(sql`select 1 from products p full join product_images i on i.sandbox_id = p.sandbox_id and i.product_id = p.id where coalesce(p.sandbox_id, i.sandbox_id) = ${seller.sandboxId} and (p.slug = ${hat} or i.path = 'non-la')`)).toEqual([])
    expect(await rows(sql`select 1 from cart_items where sandbox_id = ${seller.sandboxId}`)).toEqual([])
    expect(await deleteProduct(seller, { product: hat }, database.db)).toEqual({ refused: 'missing' })
    expect(await deleteProduct(seller, { product: cup }, database.db)).toEqual({ product: cup, status: 'hidden', hidden: true })
    expect(await deleteProduct(seller, { product: cup }, database.db)).toEqual({ product: cup, status: 'hidden', hidden: true })
    expect(await kept(seller.sandboxId, cup)).toMatchObject({ status: 'hidden', stock: 10 })
    expect((await readOrders(buyer, {}, database.db)).orders[0].items[0]).toMatchObject({ slug: cup, quantity: 2 })
    await save(seller, cup, { title: 'Cốc đã đổi tên' })
    expect(await deleteProduct(seller, { product: cup }, database.db)).toEqual({ refused: 'ordered' })
    expect((await kept(seller.sandboxId, cup)).status).toBe('pending')
    expect(await rows(sql`select 1 from products where sandbox_id = ${templateId} and slug in (${hat}, ${cup}) and status = 'active'`)).toHaveLength(2)
  })

  test('a change of stock waits for a checkout that holds the product, then moves what the checkout left by what the seller added: no unit is lost and none invented', async () => {
    const seller = await enter()
    const theForm = await form(seller, cup)
    const ordering = 'update products set stock = stock - 3 where sandbox_id = $1 and slug = $2'
    expect(await whileAnotherHolds(ordering, [seller.sandboxId, cup], () => saveProduct(seller, { ...theForm, stock: 20 }, database.db))).toEqual({ product: cup, status: 'active', sentIn: false })
    expect((await kept(seller.sandboxId, cup)).stock).toBe(12 - 3 + 8)
    const emptying = await form(seller, cup)
    expect(await whileAnotherHolds(ordering, [seller.sandboxId, cup], () => saveProduct(seller, { ...emptying, stock: 0 }, database.db))).toEqual({ product: cup, status: 'active', sentIn: false })
    expect((await kept(seller.sandboxId, cup)).stock).toBe(0)
    const refilling = await form(seller, cup)
    expect(await saveProduct(seller, { ...refilling, stock: mostInStock, stockSeen: 0 }, database.db)).toHaveProperty('status', 'active')
    expect(await saveProduct(seller, { ...refilling, stock: mostInStock, stockSeen: 0 }, database.db)).toHaveProperty('status', 'active')
    expect((await kept(seller.sandboxId, cup)).stock).toBe(mostInStock)
  })

  test('an order placed and an order cancelled between the form and its save are both kept in the stock the save leaves, which is never below zero', async () => {
    const seller = await enter()
    const theForm = await form(seller, cup)
    const buyer = await ordered(seller.sandboxId, cup, 4)
    expect(await saveProduct(seller, { ...theForm, stock: 15 }, database.db)).toEqual({ product: cup, status: 'active', sentIn: false })
    expect((await kept(seller.sandboxId, cup)).stock).toBe(12 - 4 + 3)
    const second = await form(seller, cup)
    const [{ id }] = (await readOrders(buyer, {}, database.db)).orders
    const cancelling = 'update products set stock = stock + 4 where sandbox_id = $1 and slug = $2'
    expect(await whileAnotherHolds(cancelling, [seller.sandboxId, cup], () => saveProduct(seller, { ...second, stock: 1 }, database.db))).toHaveProperty('status', 'active')
    expect((await kept(seller.sandboxId, cup)).stock).toBe(11 + 4 - 10)
    await database.db.execute(sql`update products set stock = 5 - 4 where sandbox_id = ${seller.sandboxId} and slug = ${cup}`)
    expect(await cancelOrder(buyer, { id }, database.db)).toEqual({ cancelled: id })
    expect(await saveProduct(seller, { ...second, stock: 0 }, database.db)).toHaveProperty('status', 'active')
    expect((await kept(seller.sandboxId, cup)).stock).toBe(0)
    expect(await rows(sql`select 1 from products where stock < 0`)).toEqual([])
  })

  test('stock never passes 9.999: a cancel that would carry it past the bound stops there, the database refuses a row above it, and the seller\'s form saves again afterwards', async () => {
    const seller = await enter()
    const buyer = await ordered(seller.sandboxId, cup, 2)
    expect(await save(seller, cup, { stock: mostInStock })).toMatchObject({ status: 'active' })
    expect((await kept(seller.sandboxId, cup)).stock).toBe(mostInStock)
    const [{ id }] = (await readOrders(buyer, {}, database.db)).orders
    expect(await cancelOrder(buyer, { id }, database.db)).toEqual({ cancelled: id })
    expect((await kept(seller.sandboxId, cup)).stock).toBe(mostInStock)
    expect(await save(seller, cup, { priceVnd: 101_000, stock: mostInStock - 1 })).toEqual({ product: cup, status: 'active', sentIn: false })
    expect(await kept(seller.sandboxId, cup)).toMatchObject({ stock: mostInStock - 1, price_vnd: 101_000 })
    await expect(set(seller.sandboxId, cup, sql`stock = ${mostInStock + 1}`)).rejects.toMatchObject({ cause: { constraint: 'products_stock_within_its_bound' } })
    await set(seller.sandboxId, cup, sql`stock = ${mostInStock}`)
  })

  test('a checkout waits for a seller who holds the product, and then orders at the price and from the stock the seller left', async () => {
    const seller = await enter()
    const buyer = await as(seller.sandboxId, sql`u.is_demo and u.role = 'buyer'`)
    await addToCart(buyer, { product: cup, quantity: 2 }, database.db)
    const selling = 'update products set stock = 1, price_vnd = 500000, deal_price_vnd = null where sandbox_id = $1 and slug = $2'
    expect(await whileAnotherHolds(selling, [seller.sandboxId, cup], () => placeOrder(buyer, { key: randomUUID(), payment: 'cod', address: sentTo }, database.db))).toEqual({ refused: 'soldOut' })
    await addToCart(buyer, { product: hat, quantity: 1 }, database.db)
    await database.db.execute(sql`delete from cart_items where sandbox_id = ${seller.sandboxId} and product_id = (select id from products where sandbox_id = ${seller.sandboxId} and slug = ${cup})`)
    const deleting = () => deleteProduct(seller, { product: hat }, database.db)
    const answers = await Promise.all([placeOrder(buyer, { key: randomUUID(), payment: 'cod', address: sentTo }, database.db), deleting()])
    const [{ left }] = await rows<{ left: number }>(sql`select count(*)::int as left from products where sandbox_id = ${seller.sandboxId} and slug = ${hat}`)
    expect(answers[0].checkout ? [left, answers[1].hidden] : [left, answers[0].refused, answers[1].deleted], JSON.stringify(answers)).toEqual(answers[0].checkout ? [1, true] : [0, 'empty', true])
  })

  test('a shop holds at most twenty products: the twenty-first is refused, two racing for the last place get one, and a deleted product gives its place back', async () => {
    const seller = await enter()
    for (let more = 12; more < productsPerShop - 1; more++) {
      await database.db.execute(sql`delete from rate_limits`)
      expect((await create(seller, { title: `Giỏ số ${more}` })).status).toBe('pending')
    }
    expect((await readProduct(seller, {}, database.db)).room).toBe(1)
    const racing = await heldUntilAllWait(database.url, [() => create(seller, { title: 'Một' }), () => create(seller, { title: 'Hai' })], 'products')
    expect(racing.map((answer) => ('failed' in answer ? answer.failed : (answer.status ?? answer.refused))).toSorted()).toEqual(['full', 'pending'])
    expect(await create(seller)).toEqual({ refused: 'full' })
    expect((await readProduct(seller, {}, database.db)).room).toBe(0)
    expect(await rows(sql`select count(*)::int as held from products where sandbox_id = ${seller.sandboxId} and shop_id = ${seller.shopId}`)).toEqual([{ held: productsPerShop }])
    expect(await deleteProduct(seller, { product: hat }, database.db)).toHaveProperty('deleted', true)
    expect((await create(seller)).status).toBe('pending')
  })

  test('a sandbox makes at most thirty seller changes a minute, whoever makes them and whatever they are, and another sandbox is not held up', async () => {
    const [seller, elsewhere] = [await enter(), await enter()]
    const theForm = await form(seller, cup)
    const [{ left }] = await rows<{ left: number }>(sql`select (60 - extract(second from now()))::float8 as left`)
    if (left < 20) await new Promise((resolve) => setTimeout(resolve, left * 1_000 + 250))
    for (let made = 1; made <= limits.seller.max; made++) expect((await saveProduct(seller, { ...theForm, priceVnd: 100_000 + made }, database.db)).status, String(made)).toBe('active')
    const refused = [await saveProduct(seller, { ...theForm, priceVnd: 200_000 }, database.db), await create(seller), await showOrHide(seller, { product: cup, shown: false }, database.db), await deleteProduct(seller, { product: cup }, database.db)]
    expect(refused).toEqual(Array(4).fill({ refused: 'limit' }))
    expect(await kept(seller.sandboxId, cup)).toMatchObject({ status: 'active', price_vnd: 100_000 + limits.seller.max })
    expect((await create(elsewhere)).status).toBe('pending')
    expect(await rows(sql`select count from rate_limits where key = ${`seller:${seller.sandboxId}`}`)).toEqual([{ count: limits.seller.max + 4 }])
  })

  test('the products of a shop that waits for approval, was rejected or is suspended are on no catalogue page, in no search and in no cart, and come back with the shop', async () => {
    const seller = await enter()
    const buyer = await as(seller.sandboxId, sql`u.is_demo and u.role = 'buyer'`)
    for (const status of ['pending', 'rejected', 'suspended']) {
      await database.db.execute(sql`update shops set status = ${status}::shop_status where sandbox_id = ${seller.sandboxId} and id = ${seller.shopId}`)
      const catalog = await readCatalog(database.db, seller.sandboxId)
      expect([catalog.products.filter((product) => product.shop === 'may-tre-la'), catalog.shops.filter((shop) => shop.slug === 'may-tre-la')], status).toEqual([[], []])
      expect(catalog.products).toHaveLength(36)
      expect(await searchProducts(database.db, seller.sandboxId, 'non la'), status).toEqual([])
      expect(await addToCart(buyer, { product: hat, quantity: 1 }, database.db), status).toEqual({ refused: 'gone' })
    }
    await database.db.execute(sql`update shops set status = 'active' where sandbox_id = ${seller.sandboxId} and id = ${seller.shopId}`)
    expect(await listed(seller.sandboxId)).toContain(hat)
    expect(await listed(templateId)).toHaveLength(48)
    expect(await searchProducts(database.db, seller.sandboxId, tea.slice(0, 8).replaceAll('-', ' '))).toContain(tea)
  })
})
