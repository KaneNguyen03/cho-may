import { sql } from 'drizzle-orm'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test, vi } from 'vitest'
import { writeTemplate } from '../../../seed/run.mjs'
import { templateId } from '../../../seed/template.mjs'
import { asAnotherSandbox, heldUntilAllWait, migratedDatabase, noDatabase, strangersMark } from '../db/testing'
import { addToCart, readCart, removeFromCart, setQuantity } from './cart'
import { cartLines, limits } from './limits'
import { enterAs, readVisitor, type Actor } from './users'

const tea = 'hong-tra-bao-loc-200-g'
const hat = 'non-la-co-dan-tay'
const box = 'hop-go-kham-xa-cu'
const strings = (answer: unknown): string[] =>
  typeof answer === 'string' ? [answer] : answer !== null && typeof answer === 'object' ? Object.values(answer).flatMap(strings) : []

describe.skipIf(noDatabase)('the cart, in a database that holds the template', { timeout: 120_000 }, () => {
  let database: Awaited<ReturnType<typeof migratedDatabase>>
  let visitors = 0
  const rows = async <Row>(query: ReturnType<typeof sql>) => (await database.db.execute(query)).rows as Row[]
  const held = (sandboxId: string) =>
    rows<{ slug: string; quantity: number }>(sql`
      select p.slug, c.quantity from cart_items c join products p on p.sandbox_id = c.sandbox_id and p.id = c.product_id
      where c.sandbox_id = ${sandboxId} order by c.user_id, p.slug`)
  const everyLine = () => rows(sql`select to_jsonb(c)::text as line from cart_items c order by 1`)
  const add = (actor: Actor | undefined, product: unknown, quantity: unknown = 1) => addToCart(actor, { product, quantity }, database.db)
  const set = (actor: Actor | undefined, product: unknown, quantity: unknown) => setQuantity(actor, { product, quantity }, database.db)
  const remove = (actor: Actor | undefined, product: unknown) => removeFromCart(actor, { product }, database.db)

  async function enter(role = 'buyer'): Promise<Actor> {
    const { session } = await enterAs(undefined, role, `203.0.113.${++visitors}`, database.db)
    const actor = session && (await readVisitor(session.tokenHash, database.db))?.actor
    if (!actor) throw new Error('no sandbox for the test')
    return actor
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
    await database.db.execute(sql`delete from cart_items`)
  })
  afterEach(() => void vi.unstubAllEnvs())

  test('a cart holds at most as many different products as the limits say: one more is refused as "lines", more of a product it already holds is still taken, and a line removed makes room for another', async () => {
    const buyer = await enter()
    const onSale = (await rows<{ slug: string }>(sql`select slug from products where sandbox_id = ${buyer.sandboxId} and status = 'active' and stock >= 2 order by slug limit ${cartLines + 2}`)).map((each) => each.slug)
    for (const slug of onSale.slice(0, cartLines)) expect(await add(buyer, slug), slug).toEqual({ quantity: 1 })
    const before = await everyLine()
    expect([await add(buyer, onSale[cartLines]), await set(buyer, onSale[cartLines], 1)]).toEqual([{ refused: 'lines' }, { refused: 'gone' }])
    expect(await everyLine()).toEqual(before)
    expect([await add(buyer, onSale[0]), await set(buyer, onSale[1], 2)]).toEqual([{ quantity: 2 }, { quantity: 2 }])
    expect(await remove(buyer, onSale[0])).toEqual({ quantity: 0 })
    expect([await add(buyer, onSale[cartLines]), await add(buyer, onSale[cartLines + 1])]).toEqual([{ quantity: 1 }, { refused: 'lines' }])
    expect((await readCart(buyer, database.db)).lines).toHaveLength(cartLines)
  })

  test('two more products added at the same moment to a cart that is one short of its bound, each held until both wait: one is taken, the other is refused as "lines", and the cart holds no more than it may', async () => {
    const buyer = await enter()
    const onSale = (await rows<{ slug: string }>(sql`select slug from products where sandbox_id = ${buyer.sandboxId} and status = 'active' and stock >= 2 order by slug limit ${cartLines + 1}`)).map((each) => each.slug)
    for (const slug of onSale.slice(0, cartLines - 1)) expect(await add(buyer, slug), slug).toEqual({ quantity: 1 })
    const answers = await heldUntilAllWait<object>(database.url, onSale.slice(cartLines - 1).map((slug) => () => add(buyer, slug)), 'cart_items')
    expect(answers.map((answer) => JSON.stringify(answer)).toSorted()).toEqual(['{"quantity":1}', '{"refused":"lines"}'])
    expect((await readCart(buyer, database.db)).lines).toHaveLength(cartLines)
  })

  test('a product goes into the buyer\'s own cart, more of it adds up, and the cart reads back shop by shop with the price and stock of that sandbox', async () => {
    const buyer = await enter()
    expect([await add(buyer, hat, 2), await add(buyer, tea, '1'), await add(buyer, hat, 3), await add(buyer, box)]).toEqual([{ quantity: 2 }, { quantity: 1 }, { quantity: 5 }, { quantity: 1 }])
    await database.db.execute(sql`update products set price_vnd = 99000, stock = 7 where sandbox_id = ${buyer.sandboxId} and slug = ${hat}`)
    const cart = await readCart(buyer, database.db)
    expect(cart.lines.map((line) => [line.shop, line.slug, line.quantity])).toEqual([['may-tre-la', hat, 5], ['may-tre-la', box, 1], ['vuon-cao-nguyen', tea, 1]])
    expect(cart.lines[0]).toEqual({ slug: hat, title: 'Nón lá cọ đan tay', titleEn: expect.any(String), priceVnd: 99_000, dealPriceVnd: null, stock: 7, listed: true, quantity: 5, photo: 'non-la', alt: expect.any(String), shop: 'may-tre-la', shopName: 'Mây Tre Lá' })
    expect(cart.lines[2]).toMatchObject({ priceVnd: 150_000, dealPriceVnd: 109_000 })
  })

  test.each([0, 11, -1, 1.5, '', 'ba', '1e9', null, [], {}, '2; drop table cart_items'])('a quantity of %j is refused, to add and to set', async (quantity) => {
    const buyer = await enter()
    await add(buyer, hat, 2)
    expect([await add(buyer, hat, quantity), await set(buyer, hat, quantity)]).toEqual([{ refused: 'invalid' }, { refused: 'invalid' }])
    expect(await held(buyer.sandboxId)).toEqual([{ slug: hat, quantity: 2 }])
  })

  test.each(['', 'Non-La', "non-la' or 1=1 --", '../non-la', 'a'.repeat(121), 7, null, ['non-la-co-dan-tay'], '00000000-0000-4000-8000-000400000001'])('a product named %j is refused or not found, and nothing is written', async (product) => {
    const buyer = await enter()
    const answers = [await add(buyer, product), await set(buyer, product, 1), await remove(buyer, product)]
    expect(answers.every((answer) => answer.refused === 'invalid' || answer.refused === 'gone'), JSON.stringify(answers)).toBe(true)
    expect(await everyLine()).toEqual([])
  })

  test('a cart never holds more than ten of one product, nor more than its stock', async () => {
    const buyer = await enter()
    expect([await add(buyer, hat, 6), await add(buyer, hat, 5), await add(buyer, hat, 4), await add(buyer, hat, 1)]).toEqual([{ quantity: 6 }, { refused: 'most' }, { quantity: 10 }, { refused: 'most' }])
    expect([await add(buyer, box, 4), await add(buyer, box, 3), await add(buyer, box, 1), await set(buyer, box, 4)]).toEqual([{ refused: 'most' }, { quantity: 3 }, { refused: 'most' }, { refused: 'most' }])
    await database.db.execute(sql`update products set stock = 2 where sandbox_id = ${buyer.sandboxId} and slug = ${box}`)
    expect([await set(buyer, box, 3), await set(buyer, box, 2)]).toEqual([{ refused: 'most' }, { quantity: 2 }])
    await database.db.execute(sql`update products set stock = 0 where sandbox_id = ${buyer.sandboxId} and slug in (${box}, ${tea})`)
    expect([await set(buyer, box, 1), await add(buyer, tea)]).toEqual([{ refused: 'soldOut' }, { refused: 'soldOut' }])
    expect(await held(buyer.sandboxId)).toEqual([{ slug: box, quantity: 2 }, { slug: hat, quantity: 10 }])
  })

  test('twelve taps at the same moment leave ten in the cart, not twelve', async () => {
    const buyer = await enter()
    const answers = await Promise.all(Array.from({ length: 12 }, () => add(buyer, hat)))
    expect(answers.filter((answer) => answer.refused === 'most')).toHaveLength(2)
    expect(await held(buyer.sandboxId)).toEqual([{ slug: hat, quantity: 10 }])
  })

  test('a product that is not active, a product of a shop that is not open and a product this sandbox does not have are refused', async () => {
    const [buyer, elsewhere] = [await enter(), await enter()]
    await add(buyer, tea)
    await database.db.execute(sql`update products set status = 'hidden' where sandbox_id = ${buyer.sandboxId} and slug in (${hat}, ${tea})`)
    await database.db.execute(sql`update shops set status = 'suspended' where sandbox_id = ${buyer.sandboxId} and slug = 'tiem-pho-nho'`)
    await database.db.execute(sql`delete from products where sandbox_id = ${buyer.sandboxId} and slug = ${box}`)
    expect([await add(buyer, hat), await set(buyer, tea, 2), await add(buyer, 'doi-vong-tay-cham-hoa-van'), await add(buyer, box)]).toEqual(Array(4).fill({ refused: 'gone' }))
    expect(await held(buyer.sandboxId)).toEqual([{ slug: tea, quantity: 1 }])
    const cart = await readCart(buyer, database.db)
    expect(cart.lines.map((line) => line.listed)).toEqual([false])
    expect([await add(elsewhere, hat), await add(elsewhere, box)]).toEqual([{ quantity: 1 }, { quantity: 1 }])
  })

  test.each([
    ['whose stock falls under what is asked', (actor: Actor) => sql`update products set stock = 1 where sandbox_id = ${actor.sandboxId} and slug = ${hat}`, 'most'],
    ['that its seller hides', (actor: Actor) => sql`update products set status = 'hidden' where sandbox_id = ${actor.sandboxId} and slug = ${hat}`, 'gone'],
    ['whose shop becomes the buyer\'s own', (actor: Actor) => sql`update shops set owner_id = ${actor.userId} where sandbox_id = ${actor.sandboxId} and slug = 'may-tre-la'`, 'own'],
  ] as const)('a product %s after the request was let in and just before the cart is written is refused by the write itself, to add and to set', async (_, changed, why) => {
    const justBeforeTheWrite = (actor: Actor) => {
      let statements = 0
      const get = (db: typeof database.db, key: string | symbol) => {
        if (key === 'transaction')
          return async (work: Parameters<typeof db.transaction>[0]) => {
            await db.execute(changed(actor))
            return db.transaction(work)
          }
        if (key !== 'execute') return Reflect.get(db, key, db)
        return async (query: Parameters<typeof db.execute>[0]) => {
          if (++statements === 2) await db.execute(changed(actor))
          return db.execute(query)
        }
      }
      return new Proxy(database.db, { get })
    }
    const [adding, setting] = [await enter(), await enter()]
    await add(setting, hat, 2)
    expect(await addToCart(adding, { product: hat, quantity: 5 }, justBeforeTheWrite(adding))).toEqual({ refused: why })
    expect(await setQuantity(setting, { product: hat, quantity: 5 }, justBeforeTheWrite(setting))).toEqual({ refused: why })
    expect([await held(adding.sandboxId), await held(setting.sandboxId)]).toEqual([[], [{ slug: hat, quantity: 2 }]])
  })

  test('a seller cannot put a product of their own shop into their cart, and can put another shop\'s', async () => {
    const seller = await enter('seller')
    expect([await add(seller, hat), await add(seller, tea, 2)]).toEqual([{ refused: 'own' }, { quantity: 2 }])
    expect(await held(seller.sandboxId)).toEqual([{ slug: tea, quantity: 2 }])
  })

  test('nobody, an admin, a suspended user, a visitor of an expired sandbox and an actor who names the template have no cart', async () => {
    const [buyer, admin, late] = [await enter(), await enter('admin'), await enter()]
    const suspended = { ...buyer }
    const inTheTemplate = { ...buyer, sandboxId: templateId }
    await add(buyer, hat)
    await add(late, hat)
    await database.db.execute(sql`update users set status = 'suspended' where sandbox_id = ${buyer.sandboxId} and id = ${buyer.userId}`)
    await database.db.execute(sql`update sandboxes set expires_at = now() - interval '1 second' where id = ${late.sandboxId}`)
    await database.db.execute(sql`insert into cart_items (sandbox_id, user_id, product_id, quantity) select ${templateId}::uuid, user_id, product_id, quantity from cart_items where sandbox_id = ${buyer.sandboxId}`)
    const before = await everyLine()
    for (const [actor, why] of [[undefined, 'nobody'], [admin, 'role'], [suspended, 'nobody'], [late, 'nobody'], [inTheTemplate, 'nobody']] as const) {
      expect([await add(actor, tea), await set(actor, hat, 2)], why).toEqual([{ refused: why }, { refused: why }])
      expect(await remove(actor, hat), why).toEqual({ refused: why === 'nobody' && actor ? 'gone' : why })
      const cart = await readCart(actor, database.db)
      expect([cart.lines, cart.refused], why).toEqual([[], actor && why === 'nobody' ? undefined : why])
    }
    expect(await everyLine()).toEqual(before)
    expect(before).toHaveLength(3)
  })

  test('setting and removing act on the actor\'s own line, never on the line another buyer of the same sandbox holds', async () => {
    const buyer = await enter()
    const [{ id }] = await rows<{ id: string }>(sql`insert into users (sandbox_id, email, display_name, role) values (${buyer.sandboxId}, 'hai@chomay.example', 'Hai', 'buyer') returning id`)
    const other: Actor = { ...buyer, userId: id }
    await add(buyer, hat, 2)
    await add(other, hat, 3)
    expect([await set(buyer, tea, 1), await set(buyer, hat, 9), await remove(buyer, tea), await remove(buyer, hat), await remove(buyer, hat)]).toEqual([{ refused: 'gone' }, { quantity: 9 }, { refused: 'gone' }, { quantity: 0 }, { refused: 'gone' }])
    expect(await held(buyer.sandboxId)).toEqual([{ slug: hat, quantity: 3 }])
    const theirs = await readCart(other, database.db)
    expect(theirs.lines.map((line) => line.quantity)).toEqual([3])
  })

  test('a cart is read and changed in the actor\'s own sandbox only, though users and products have the same ids in every sandbox', async () => {
    const [mine, theirs] = [await enter(), await enter()]
    expect([mine.userId, mine.sandboxId === theirs.sandboxId]).toEqual([theirs.userId, false])
    await add(mine, hat, 2)
    await add(theirs, hat, 5)
    await add(theirs, tea, 1)
    const asThem = await asAnotherSandbox(database.db, theirs.sandboxId, () => readCart(theirs, database.db))
    expect(strings(asThem).length).toBeGreaterThan(8)
    expect(strings(asThem).filter((text) => !text.endsWith(strangersMark))).toEqual([])
    expect(JSON.stringify(await readCart(mine, database.db))).not.toContain(strangersMark)
    const before = await held(theirs.sandboxId)
    expect([await set(mine, hat, 1), await remove(mine, hat), await remove(mine, tea)]).toEqual([{ quantity: 1 }, { quantity: 0 }, { refused: 'gone' }])
    expect([await held(theirs.sandboxId), await held(mine.sandboxId), await held(templateId)]).toEqual([before, [], []])
  })

  test('the 121st change of a minute in one sandbox is refused, and another sandbox still fills its cart', async () => {
    const [buyer, elsewhere] = [await enter(), await enter()]
    await database.db.execute(sql`select pg_sleep(case when extract(second from now()) > 40 then 60.25 - extract(second from now()) else 0 end)`)
    await add(buyer, hat)
    await database.db.execute(sql`update rate_limits set count = ${limits.cart.max} where key = ${`cart:${buyer.sandboxId}`}`)
    expect([await add(buyer, tea), await set(buyer, hat, 2), await remove(buyer, hat)]).toEqual(Array(3).fill({ refused: 'limit' }))
    expect(await add(elsewhere, tea)).toEqual({ quantity: 1 })
    expect(await held(buyer.sandboxId)).toEqual([{ slug: hat, quantity: 1 }])
  })
})
