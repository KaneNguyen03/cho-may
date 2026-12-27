import { sql } from 'drizzle-orm'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test, vi } from 'vitest'
import { writeTemplate } from '../../../seed/run.mjs'
import { template, templateId } from '../../../seed/template.mjs'
import { heldUntilAllWait, migratedDatabase, noDatabase } from '../db/testing'
import { readCatalog, readWords } from './catalog'
import { limits, shopsPerSandbox } from './limits'
import { createProduct } from './products'
import { library, openShop, readShop, saveShop } from './shops'
import { enterAs, readVisitor, type Actor } from './users'

const stall = { name: 'Sạp Vải Chợ Hôm', description: 'Vải lanh, vải bông và khăn dệt tay.', province: 'Hà Nội', picture: 'khan-tho-cam' }

test('the library a seller chooses from is the template\'s own photographs, each with words for it, and every seeded shop shows one of them', () => {
  expect(library).toHaveLength(48)
  expect(new Set(library.map((each) => each.photo)).size).toBe(48)
  expect(library.filter((each) => !/^[a-z0-9-]+$/.test(each.photo) || !each.alt.trim())).toEqual([])
  expect(template.shops.map((shop) => library.some((each) => each.photo === shop.picture))).toEqual(Array(6).fill(true))
})

describe.skipIf(noDatabase)('a seller\'s shop, in a database that holds the template', { timeout: 120_000 }, () => {
  let database: Awaited<ReturnType<typeof migratedDatabase>>
  let visitors = 0
  const rows = async <Row>(query: ReturnType<typeof sql>) => (await database.db.execute(query)).rows as Row[]
  const shopsOf = (sandboxId: string) => rows<Record<string, unknown>>(sql`select s.*, u.email, u.role from shops s join users u on u.sandbox_id = s.sandbox_id and u.id = s.owner_id where s.sandbox_id = ${sandboxId} order by s.created_at, s.slug`)
  const everyShop = (sandboxId: string) => rows(sql`select to_jsonb(s)::text as kept from shops s where sandbox_id = ${sandboxId} order by 1`)

  async function enter(role = 'seller'): Promise<Actor> {
    const { session } = await enterAs(undefined, role, `203.0.113.${++visitors}`, database.db)
    const actor = session && (await readVisitor(session.tokenHash, database.db))?.actor
    if (!actor) throw new Error('no sandbox for the test')
    return actor
  }
  async function as(sandboxId: string, who: ReturnType<typeof sql>): Promise<Actor> {
    const [user] = await rows<{ id: string; role: Actor['role']; shop: string | null }>(sql`select u.id, u.role, (select s.id from shops s where s.sandbox_id = u.sandbox_id and s.owner_id = u.id) as shop from users u where u.sandbox_id = ${sandboxId} and ${who}`)
    return { sandboxId, userId: user.id, role: user.role, shopId: user.shop }
  }
  async function buyers(sandboxId: string, count: number): Promise<Actor[]> {
    const made = await rows<{ id: string }>(sql`insert into users (sandbox_id, email, display_name, role) select ${sandboxId}::uuid, 'mua' || n || '@chomay.example', 'Người mua ' || n, 'buyer' from generate_series(1, ${count}::int) n returning id`)
    return made.map(({ id }) => ({ sandboxId, userId: id, role: 'buyer', shopId: null }))
  }

  beforeAll(async () => {
    database = await migratedDatabase()
    await writeTemplate(database.url)
  }, 60_000)
  afterAll(() => database?.close())
  beforeEach(async () => {
    vi.stubEnv('IP_HASH_SECRET', 'a-secret-for-tests-only-0123456789')
    await database.db.execute(sql`delete from rate_limits`)
    await database.db.execute(sql`delete from sandboxes where not is_template`)
  })
  afterEach(() => void vi.unstubAllEnvs())

  test('a seller reads their own shop with its counts, and changes its name, words, province and picture: the catalogue of that sandbox shows it, and no other shop, sandbox or the template changes', async () => {
    const [seller, elsewhere] = [await enter(), await enter()]
    expect(await readShop(seller, database.db)).toEqual({ shop: { slug: 'may-tre-la', name: 'Mây Tre Lá', description: expect.any(String), province: 'Hà Nội', picture: 'gio-may', status: 'active' }, counts: { active: 12 }, soldOut: 0 })
    const before = [await everyShop(elsewhere.sandboxId), await everyShop(templateId), (await shopsOf(seller.sandboxId)).filter((shop) => shop.slug !== 'may-tre-la')]
    expect(await saveShop(seller, { name: '  Mây\u200b Tre\n Lá Mới ', description: 'Đan lát <b>thủ công</b>.', province: 'Huế', picture: 'non-la' }, database.db)).toEqual({ shop: 'may-tre-la' })
    const mine = (await readCatalog(database.db, seller.sandboxId)).shops.find((shop) => shop.slug === 'may-tre-la')
    expect(mine).toEqual({ slug: 'may-tre-la', name: 'Mây Tre Lá Mới', province: 'Huế', picture: 'non-la' })
    expect(await readWords(database.db, seller.sandboxId, 'shops', 'may-tre-la')).toMatchObject({ description: 'Đan lát <b>thủ công</b>.', descriptionEn: null })
    expect(await saveShop(seller, { name: 'Mây Tre Lá Mới', description: 'Đan lát <b>thủ công</b>.', province: 'Huế' }, database.db)).toEqual({ shop: 'may-tre-la' })
    expect((await readShop(seller, database.db)).shop).toMatchObject({ picture: null, status: 'active' })
    expect([await everyShop(elsewhere.sandboxId), await everyShop(templateId), (await shopsOf(seller.sandboxId)).filter((shop) => shop.slug !== 'may-tre-la')]).toEqual(before)
    const sellerB = await as(seller.sandboxId, sql`u.email = 'vuon@chomay.example'`)
    const seeded = (await readShop(sellerB, database.db)).shop
    expect(await saveShop(sellerB, { name: seeded?.name, description: seeded?.description, province: 'Lâm Đồng', picture: seeded?.picture }, database.db)).toEqual({ shop: 'vuon-cao-nguyen' })
    expect((await shopsOf(seller.sandboxId)).find((shop) => shop.slug === 'vuon-cao-nguyen')).toMatchObject({ description_en: expect.stringMatching(/\S/), name: 'Vườn Cao Nguyên' })
    expect((await readShop(seller, database.db)).shop?.name).toBe('Mây Tre Lá Mới')
  })

  test.each([
    ['name', ''], ['name', ' \u200b '], ['name', 'x'.repeat(41)], ['name', 7], ['description', ''], ['description', 'x'.repeat(301)], ['province', 'Sài Gòn'], ['province', ''],
    ['picture', 'khong-co'], ['picture', 'https://evil.example/x.png'], ['picture', '/catalog/non-la-400.webp'], ['picture', 7],
  ] as const)('a shop whose %s is %j is refused, to save and to open, and nothing is written', async (field, typed) => {
    const seller = await enter()
    const buyer = await as(seller.sandboxId, sql`u.is_demo and u.role = 'buyer'`)
    const before = await everyShop(seller.sandboxId)
    expect(await saveShop(seller, { ...stall, [field]: typed }, database.db)).toEqual({ refused: 'invalid', fields: [field] })
    expect(await openShop(buyer, { ...stall, [field]: typed }, database.db)).toEqual({ refused: 'invalid', fields: [field] })
    expect(await everyShop(seller.sandboxId)).toEqual(before)
  })

  test('nobody, a buyer and an admin save no shop; nobody, a seller and an admin open none; a seller of another sandbox reaches only their own', async () => {
    const [seller, elsewhere] = [await enter(), await enter()]
    const buyer = await as(seller.sandboxId, sql`u.is_demo and u.role = 'buyer'`)
    const admin = await as(seller.sandboxId, sql`u.is_demo and u.role = 'admin'`)
    const before = [await everyShop(seller.sandboxId), await everyShop(templateId)]
    expect([await saveShop(undefined, stall, database.db), await saveShop(buyer, stall, database.db), await saveShop(admin, stall, database.db), await saveShop({ ...buyer, role: 'seller' }, stall, database.db), await saveShop({ ...seller, sandboxId: templateId }, stall, database.db)].map((answer) => answer.refused)).toEqual(['nobody', 'role', 'role', 'missing', 'missing'])
    expect([await openShop(undefined, stall, database.db), await openShop(seller, stall, database.db), await openShop(admin, stall, database.db), await openShop({ ...seller, role: 'buyer' }, stall, database.db), await openShop({ ...buyer, sandboxId: templateId }, stall, database.db)].map((answer) => answer.refused)).toEqual(['nobody', 'role', 'role', 'nobody', 'nobody'])
    expect([await readShop(undefined, database.db), await readShop(admin, database.db), await readShop(buyer, database.db)]).toEqual([{ counts: {}, soldOut: 0, refused: 'nobody' }, { counts: {}, soldOut: 0, refused: 'role' }, { counts: {}, soldOut: 0 }])
    expect(await saveShop(elsewhere, stall, database.db)).toEqual({ shop: 'may-tre-la' })
    expect([await everyShop(seller.sandboxId), await everyShop(templateId)]).toEqual(before)
  })

  test('a buyer opens a shop: it waits for an admin under an address made here, its owner stays a buyer who can list nothing, and it is on no catalogue page; a second ask is refused, and a rejected shop applies again', async () => {
    const seller = await enter()
    const buyer = await as(seller.sandboxId, sql`u.is_demo and u.role = 'buyer'`)
    const answer = await openShop(buyer, stall, database.db)
    expect(answer).toEqual({ shop: expect.stringMatching(/^sap-vai-cho-hom-[a-z0-9]{5}$/) })
    expect((await shopsOf(seller.sandboxId)).find((shop) => shop.slug === answer.shop)).toMatchObject({ status: 'pending', role: 'buyer', email: 'mua@chomay.example', name: stall.name, picture: 'khan-tho-cam', description_en: null })
    expect(await readShop(buyer, database.db)).toEqual({ shop: { slug: answer.shop, ...stall, status: 'pending' }, counts: {}, soldOut: 0 })
    expect((await readCatalog(database.db, seller.sandboxId)).shops.map((shop) => shop.slug)).not.toContain(answer.shop)
    const opened = { ...buyer, shopId: 'x' }
    expect(await createProduct(opened, { title: 'Khăn', description: 'Khăn dệt.', category: 'thoi-trang', priceVnd: 1_000, stock: 1, photos: ['khan-tho-cam'] }, database.db)).toEqual({ refused: 'role' })
    expect(await createProduct({ ...opened, role: 'seller' }, { title: 'Khăn', description: 'Khăn dệt.', category: 'thoi-trang', priceVnd: 1_000, stock: 1, photos: ['khan-tho-cam'] }, database.db)).toEqual({ refused: 'missing' })
    expect(await openShop(buyer, { ...stall, name: 'Tên khác' }, database.db)).toEqual({ refused: 'state' })
    for (const status of ['active', 'suspended']) {
      await database.db.execute(sql`update shops set status = ${status}::shop_status where sandbox_id = ${seller.sandboxId} and slug = ${answer.shop}`)
      expect(await openShop(buyer, stall, database.db), status).toEqual({ refused: 'state' })
    }
    await database.db.execute(sql`update shops set status = 'rejected' where sandbox_id = ${seller.sandboxId} and slug = ${answer.shop}`)
    expect(await openShop(buyer, { ...stall, name: 'Sạp Vải Mới', picture: null }, database.db)).toEqual({ shop: answer.shop })
    expect((await shopsOf(seller.sandboxId)).find((shop) => shop.slug === answer.shop)).toMatchObject({ status: 'pending', name: 'Sạp Vải Mới', picture: null, role: 'buyer' })
    expect(await rows(sql`select 1 from shops where sandbox_id = ${templateId} and slug = ${answer.shop}`)).toEqual([])
  })

  test('a sandbox holds at most as many shops as the limits say: two buyers racing for the last place get one, and the next is refused', async () => {
    const seller = await enter()
    const asking = await buyers(seller.sandboxId, shopsPerSandbox - 6 + 2)
    for (const buyer of asking.slice(0, shopsPerSandbox - 6 - 1)) expect(await openShop(buyer, stall, database.db)).toHaveProperty('shop')
    const racing = await heldUntilAllWait(database.url, asking.slice(-3, -1).map((buyer) => () => openShop(buyer, stall, database.db)), 'shops')
    expect(racing.map((answer) => ('failed' in answer ? answer.failed : answer.shop ? 'opened' : answer.refused)).toSorted()).toEqual(['full', 'opened'])
    expect(await openShop(asking.at(-1), stall, database.db)).toEqual({ refused: 'full' })
    expect(await rows(sql`select count(*)::int as held, count(distinct slug)::int as addresses from shops where sandbox_id = ${seller.sandboxId}`)).toEqual([{ held: shopsPerSandbox, addresses: shopsPerSandbox }])
  })

  test('opening and saving shops are counted with every other seller change of the sandbox: thirty a minute', async () => {
    const seller = await enter()
    const [buyer] = await buyers(seller.sandboxId, 1)
    await database.db.execute(sql`select pg_sleep(case when extract(second from now()) > 40 then 60.25 - extract(second from now()) else 0 end)`)
    for (let made = 1; made <= limits.seller.max; made++) expect(await saveShop(seller, { ...stall, name: `Tên ${made}` }, database.db), String(made)).toEqual({ shop: 'may-tre-la' })
    expect([await saveShop(seller, stall, database.db), await openShop(buyer, stall, database.db)]).toEqual([{ refused: 'limit' }, { refused: 'limit' }])
    expect((await readShop(seller, database.db)).shop?.name).toBe(`Tên ${limits.seller.max}`)
  })
})
