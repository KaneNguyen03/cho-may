import { sql } from 'drizzle-orm'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test, vi } from 'vitest'
import { writeTemplate } from '../../../seed/run.mjs'
import { templateId } from '../../../seed/template.mjs'
import { verifyPassword } from '../auth/passwords'
import { hashToken, issuedHash } from '../auth/session'
import { migratedDatabase, noDatabase } from '../db/testing'
import { limits } from './limits'
import { enterAs, readVisitor, register, signIn, signOut, startOver, type Answer } from './users'

vi.mock('../auth/passwords', async (original) => {
  const real = await original<typeof import('../auth/passwords')>()
  return { ...real, hashPassword: (password: string) => real.hashPassword(password, { N: 1_024, r: 8, p: 1 }), verifyPassword: vi.fn(real.verifyPassword) }
})

const password = 'mật khẩu dài 12'
const second = { name: 'Người mua thứ hai', email: 'Hai@Chomay.Example', password }

describe.skipIf(noDatabase)('sessions and accounts, in a database that holds the template', { timeout: 120_000 }, () => {
  let database: Awaited<ReturnType<typeof migratedDatabase>>
  let visitors = 0
  const rows = async <Row>(query: ReturnType<typeof sql>) => (await database.db.execute(query)).rows as Row[]
  const address = () => `203.0.113.${++visitors}`
  const expire = (sandboxId: string) => database.db.execute(sql`update sandboxes set expires_at = now() - interval '1 second' where id = ${sandboxId}`)
  const stored = async () => JSON.stringify(await rows(sql`select to_jsonb(s) as row from sessions s union all select to_jsonb(u) from users u union all select to_jsonb(r) from rate_limits r`))

  async function entered(answer: Answer | Promise<Answer>) {
    const { session, refused } = await answer
    if (!session || refused) throw new Error(`refused: ${refused}`)
    return session
  }
  const enter = (role = 'buyer') => entered(enterAs(undefined, role, address(), database.db))
  const who = async (tokenHash: string) => (await readVisitor(tokenHash, database.db))?.actor

  beforeAll(async () => {
    database = await migratedDatabase()
    await writeTemplate(database.url)
  }, 60_000)
  afterAll(() => database?.close())
  beforeEach(async () => {
    vi.stubEnv('IP_HASH_SECRET', 'a-secret-for-tests-only-0123456789')
    vi.mocked(verifyPassword).mockClear()
    await database.db.execute(sql`delete from rate_limits`)
    await database.db.execute(sql`delete from sandboxes where not is_template`)
  })
  afterEach(() => void vi.unstubAllEnvs())

  test('one tap makes a sandbox and a session as its demo buyer, which ends when the sandbox does', async () => {
    const session = await enter()
    expect(session.token.split('.')[1]).toBe(String(Math.ceil(session.expiresAt.getTime() / 1000)))
    const [sandbox] = await rows<{ id: string; ends: string }>(sql`select id, expires_at::text as ends from sandboxes where not is_template`)
    expect(session.sandboxId).toBe(sandbox.id)
    expect(await rows(sql`select sandbox_id, expires_at::text as ends from sessions`)).toEqual([{ sandbox_id: sandbox.id, ends: sandbox.ends }])
    expect(await readVisitor(session.tokenHash, database.db)).toMatchObject({
      sandboxId: sandbox.id,
      name: 'Người mua thử',
      demo: true,
      secondsLeft: expect.closeTo(24 * 3_600, -2),
      actor: { sandboxId: sandbox.id, role: 'buyer', shopId: null },
    })
    expect(Math.abs(session.expiresAt.getTime() - Date.now() - 24 * 3_600_000)).toBeLessThan(60_000)
  })

  test('only the hash of a token and the hash of a password are stored, and no email in a counter', async () => {
    const session = await entered(register((await enter()).tokenHash, second, address(), database.db))
    await signIn(session.tokenHash, { email: second.email, password: 'sai' }, address(), database.db)
    const kept = await stored()
    expect(issuedHash(session.token)).toBe(session.tokenHash)
    expect(kept).toContain(hashToken(session.token))
    for (const secret of [session.token, session.token.split('.')[0], password]) expect(kept).not.toContain(secret)
    expect(await rows(sql`select key from rate_limits where key ilike '%chomay%'`)).toEqual([])
    expect(await rows(sql`select password_hash from users where email = 'hai@chomay.example'`)).toEqual([{ password_hash: expect.stringMatching(/^scrypt\$N=/) }])
  })

  test('another tap makes the visitor the seller of the same sandbox under a new token, and the old token is refused', async () => {
    const buyer = await enter()
    const seller = await entered(enterAs(buyer.tokenHash, 'seller', address(), database.db))
    expect([seller.sandboxId, seller.token === buyer.token]).toEqual([buyer.sandboxId, false])
    expect(await who(buyer.tokenHash)).toBeUndefined()
    expect(await who(seller.tokenHash)).toMatchObject({ role: 'seller', shopId: expect.stringMatching(/-0002/) })
    expect((await who((await entered(enterAs(seller.tokenHash, 'admin', address(), database.db))).tokenHash))?.role).toBe('admin')
    expect(await rows(sql`select 1 from sandboxes where not is_template`)).toHaveLength(1)
    expect(await rows(sql`select 1 from sessions`)).toHaveLength(1)
  })

  test.each(['owner', '', null, { role: 'admin' }, "buyer' or 1=1 --"])('a role of %j is refused and nothing is made', async (role) => {
    expect(await enterAs(undefined, role, address(), database.db)).toEqual({ refused: 'invalid' })
    expect(await rows(sql`select 1 from sandboxes where not is_template`)).toEqual([])
  })

  test('a session of an expired sandbox is refused at once, and a tap then starts a new sandbox', async () => {
    const old = await enter()
    await expire(old.sandboxId)
    expect(await readVisitor(old.tokenHash, database.db)).toBeUndefined()
    expect(await signOut(old.tokenHash, database.db)).toEqual({})
    expect(await startOver(old.tokenHash, database.db)).toBe(0)
    expect(await signIn(old.tokenHash, { email: 'mua@chomay.example', password }, address(), database.db)).toEqual({ refused: 'wrong' })
    expect((await enter()).sandboxId).not.toBe(old.sandboxId)
    expect((await entered(enterAs(old.tokenHash, 'buyer', address(), database.db))).sandboxId).not.toBe(old.sandboxId)
  })

  test('a session of a suspended user acts as nobody, and nobody can enter as that user', async () => {
    const buyer = await enter()
    await database.db.execute(sql`update users set status = 'suspended' where sandbox_id = ${buyer.sandboxId} and is_demo and role = 'buyer'`)
    expect(await readVisitor(buyer.tokenHash, database.db)).toEqual({ sandboxId: buyer.sandboxId, expiresAt: buyer.expiresAt, secondsLeft: expect.any(Number) })
    expect(await enterAs(buyer.tokenHash, 'buyer', address(), database.db)).toEqual({ refused: 'suspended' })
    expect(await rows(sql`select token_hash from sessions`)).toEqual([{ token_hash: buyer.tokenHash }])
    expect((await who((await entered(enterAs(buyer.tokenHash, 'seller', address(), database.db))).tokenHash))?.role).toBe('seller')
  })

  test('no session can be made in the template, whatever is asked', async () => {
    await database.db.execute(sql`insert into sessions (token_hash, sandbox_id, expires_at) values ('planted', ${templateId}, now() + interval '1 hour')`)
    expect(await readVisitor('planted', database.db)).toBeUndefined()
    expect(await startOver('planted', database.db)).toBe(0)
    expect(await register('planted', second, address(), database.db)).toMatchObject({ session: { sandboxId: expect.not.stringMatching(templateId) } })
    expect(await rows(sql`select 1 from users where sandbox_id = ${templateId} and not email like '%@chomay.example'`)).toEqual([])
    expect(await rows(sql`select 1 from sessions where sandbox_id = ${templateId} and token_hash <> 'planted'`)).toEqual([])
  })

  test('registering signs the visitor in as a new buyer, and an email used in this sandbox is refused there and accepted in another', async () => {
    const mine = await enter()
    const registered = await entered(register(mine.tokenHash, second, address(), database.db))
    expect([registered.sandboxId, await who(mine.tokenHash)]).toEqual([mine.sandboxId, undefined])
    expect(await readVisitor(registered.tokenHash, database.db)).toMatchObject({ name: second.name, demo: false, actor: { role: 'buyer', shopId: null } })
    for (const email of ['hai@chomay.example', ' HAI@CHOMAY.EXAMPLE ', 'mua@chomay.example'])
      expect(await register(registered.tokenHash, { ...second, email }, address(), database.db), email).toEqual({ refused: 'taken' })
    expect((await who(registered.tokenHash))?.role).toBe('buyer')
    const elsewhere = await entered(register(undefined, second, address(), database.db))
    expect(elsewhere.sandboxId).not.toBe(mine.sandboxId)
    expect(await rows(sql`select sandbox_id from users where email = 'hai@chomay.example' order by sandbox_id`)).toHaveLength(2)
  })

  test.each([
    [{ ...second, email: 'không phải email' }, ['email']],
    [{ ...second, password: '1234567' }, ['password']],
    [{ name: ' ', email: `${'a'.repeat(250)}@b.example`, password: 'x'.repeat(129) }, ['name', 'email', 'password']],
    [{ ...second, name: 'x'.repeat(61) }, ['name']],
    [{ ...second, name: 'Tên có \u0000 ở giữa' }, ['name']],
    [{ ...second, name: 'Hai\ndòng' }, ['name']],
    [null, ['undefined']],
  ])('a registration of %j is refused by its fields, and nothing is made', async (typed, fields) => {
    expect(await register(undefined, typed, address(), database.db)).toEqual({ refused: 'invalid', fields })
    expect(await rows(sql`select 1 from sandboxes where not is_template`)).toEqual([])
  })

  test('a sixth registration within the hour is refused in that sandbox, from any address, and allowed in another', async () => {
    let mine = await enter()
    for (let made = 1; made <= limits.register.max; made++)
      mine = await entered(register(mine.tokenHash, { ...second, email: `${made}@chomay.example` }, address(), database.db))
    expect(await register(mine.tokenHash, { ...second, email: '6@chomay.example' }, address(), database.db)).toEqual({ refused: 'limit' })
    expect(await rows(sql`select 1 from users where email = '6@chomay.example'`)).toEqual([])
    await entered(register((await enter()).tokenHash, { ...second, email: '6@chomay.example' }, address(), database.db))
  })

  test('signing in gives a new token as that user; a wrong password and an unknown email get the same answer after the same work', async () => {
    const mine = await entered(enterAs((await entered(register(undefined, second, address(), database.db))).tokenHash, 'seller', address(), database.db))
    const tried = (email: string, typed: string) => signIn(mine.tokenHash, { email, password: typed }, address(), database.db)
    vi.mocked(verifyPassword).mockClear()
    const answers = [await tried(second.email, 'sai mật khẩu'), await tried('khong-co@chomay.example', password), await tried('mua@chomay.example', password)]
    expect(answers).toEqual([{ refused: 'wrong' }, { refused: 'wrong' }, { refused: 'wrong' }])
    expect(vi.mocked(verifyPassword).mock.calls.map(([typed, hash]) => [typed, hash?.slice(0, 7)])).toEqual([
      ['sai mật khẩu', 'scrypt$'],
      [password, undefined],
      [password, undefined],
    ])
    expect((await who(mine.tokenHash))?.role).toBe('seller')
    const session = await entered(tried(' hai@chomay.example', password))
    expect([session.sandboxId, session.token === mine.token, await who(mine.tokenHash)]).toEqual([mine.sandboxId, false, undefined])
    expect(await readVisitor(session.tokenHash, database.db)).toMatchObject({ name: second.name, actor: { role: 'buyer' } })
  })

  test('a visitor without a sandbox, or in another sandbox, cannot sign in to an account, and no password is worked on for nobody', async () => {
    await entered(register(undefined, second, address(), database.db))
    const elsewhere = await enter()
    vi.mocked(verifyPassword).mockClear()
    const typed = { email: second.email, password }
    expect(await signIn(undefined, typed, address(), database.db)).toEqual({ refused: 'wrong' })
    expect(await signIn('made-up', typed, address(), database.db)).toEqual({ refused: 'wrong' })
    expect(await signIn(elsewhere.tokenHash, { password }, address(), database.db)).toEqual({ refused: 'wrong' })
    expect(verifyPassword).not.toHaveBeenCalled()
    expect(await signIn(elsewhere.tokenHash, typed, address(), database.db)).toEqual({ refused: 'wrong' })
    expect((await who(elsewhere.tokenHash))?.role).toBe('buyer')
  })

  test('an eleventh sign-in in fifteen minutes is refused from one address, and for one account from any address, right password or not', async () => {
    const mine = await entered(register(undefined, second, address(), database.db))
    const from = address()
    for (let tried = 1; tried <= limits.signIn.max; tried++)
      expect(await signIn(mine.tokenHash, { email: `${tried}@chomay.example`, password }, from, database.db), `try ${tried}`).toEqual({ refused: 'wrong' })
    expect(await signIn(mine.tokenHash, { email: second.email, password }, from, database.db)).toEqual({ refused: 'limit' })
    for (let tried = 2; tried <= limits.signIn.max; tried++)
      expect(await signIn(mine.tokenHash, { email: second.email, password: 'sai' }, address(), database.db), `try ${tried}`).toEqual({ refused: 'wrong' })
    expect(await signIn(mine.tokenHash, { email: second.email, password }, address(), database.db)).toEqual({ refused: 'limit' })
    expect((await who(mine.tokenHash))?.role).toBe('buyer')
    const other = await entered(register(undefined, second, address(), database.db))
    await entered(signIn(other.tokenHash, { email: second.email, password }, address(), database.db))
  })

  test('the thirty-first password of an hour is not worked on, whoever asks and from any address, and the one-tap roles go on working', async () => {
    const mine = await entered(register(undefined, second, address(), database.db))
    const other = await enter()
    await database.db.execute(sql`update rate_limits set count = ${limits.passwordWork.max - 1} where key = 'passwordWork:everyone'`)
    const thirtieth = await entered(signIn(mine.tokenHash, { email: second.email, password }, address(), database.db))
    vi.mocked(verifyPassword).mockClear()
    expect(await signIn(thirtieth.tokenHash, { email: second.email, password }, address(), database.db)).toEqual({ refused: 'busy' })
    expect(await signIn(other.tokenHash, { email: 'ai-do@chomay.example', password }, address(), database.db)).toEqual({ refused: 'busy' })
    expect(await register(other.tokenHash, { ...second, email: 'moi@chomay.example' }, address(), database.db)).toEqual({ refused: 'busy' })
    expect(verifyPassword).not.toHaveBeenCalled()
    expect(await rows(sql`select 1 from users where email = 'moi@chomay.example'`)).toEqual([])
    expect(await rows(sql`select count from rate_limits where key = 'passwordWork:everyone'`)).toEqual([{ count: limits.passwordWork.max + 3 }])
    expect((await who((await entered(enterAs(other.tokenHash, 'seller', address(), database.db))).tokenHash))?.role).toBe('seller')
  })

  test('the thirty-first role tap or sign-out of a minute in one sandbox is refused and leaves its session as it was, and another sandbox still changes roles', async () => {
    const [mine, elsewhere] = [await enter(), await enter()]
    for (let tapped = 1; tapped <= 3; tapped++) expect(await enterAs(undefined, 'buyer', address(), database.db), 'a first tap makes a sandbox and is counted there').toHaveProperty('session')
    expect(await rows(sql`select 1 from rate_limits where key like 'session:%'`)).toEqual([])
    const asSeller = await entered(enterAs(mine.tokenHash, 'seller', address(), database.db))
    expect(await rows(sql`select count from rate_limits where key = ${`session:${mine.sandboxId}`}`)).toEqual([{ count: 1 }])
    await database.db.execute(sql`
      insert into rate_limits (key, window_start, count)
      select ${`session:${mine.sandboxId}`}, to_timestamp((floor(extract(epoch from now()) / 60) + n) * 60), ${limits.session.max}::int from generate_series(0, 1) n
      on conflict (key, window_start) do update set count = excluded.count`)
    const before = await rows(sql`select to_jsonb(s) as row from sessions s order by token_hash`)
    expect(await enterAs(asSeller.tokenHash, 'admin', address(), database.db)).toEqual({ refused: 'limit' })
    expect(await signOut(asSeller.tokenHash, database.db)).toEqual({ refused: 'limit' })
    expect(await rows(sql`select to_jsonb(s) as row from sessions s order by token_hash`)).toEqual(before)
    expect((await who(asSeller.tokenHash))?.role).toBe('seller')
    const asAdminElsewhere = await entered(enterAs(elsewhere.tokenHash, 'admin', address(), database.db))
    expect((await who(asAdminElsewhere.tokenHash))?.role).toBe('admin')
    expect(await entered(signOut(asAdminElsewhere.tokenHash, database.db))).toHaveProperty('sandboxId', elsewhere.sandboxId)
  })

  test('signing out keeps the sandbox under a new token with nobody signed in, and the visitor can sign in again', async () => {
    const mine = await entered(register(undefined, second, address(), database.db))
    const out = await entered(signOut(mine.tokenHash, database.db))
    expect(await readVisitor(mine.tokenHash, database.db)).toBeUndefined()
    expect(await readVisitor(out.tokenHash, database.db)).toEqual({ sandboxId: mine.sandboxId, expiresAt: mine.expiresAt, secondsLeft: expect.any(Number) })
    expect(await signOut(undefined, database.db)).toEqual({})
    const back = await entered(signIn(out.tokenHash, { email: second.email, password }, address(), database.db))
    expect(await readVisitor(back.tokenHash, database.db)).toMatchObject({ sandboxId: mine.sandboxId, name: second.name })
  })

  test('eight requests at the same moment with one token leave one session in that sandbox, not eight', async () => {
    const mine = await enter()
    const out = await Promise.all(Array.from({ length: 8 }, () => signOut(mine.tokenHash, database.db)))
    expect(out.filter((answer) => answer.session)).toHaveLength(1)
    expect(await rows(sql`select 1 from sessions where sandbox_id = ${mine.sandboxId}`)).toHaveLength(1)
    const next = out.find((answer) => answer.session)!.session!
    const from = address()
    await Promise.all(Array.from({ length: 8 }, () => enterAs(next.tokenHash, 'admin', from, database.db)))
    expect(await rows(sql`select sandbox_id from sessions group by sandbox_id having count(*) > 1`)).toEqual([])
    expect(await rows(sql`select 1 from sessions where sandbox_id = ${mine.sandboxId}`)).toHaveLength(1)
  })

  test('starting over removes the visitor\'s sandbox with its accounts and sessions, and no other sandbox', async () => {
    const [mine, theirs] = [await entered(register(undefined, second, address(), database.db)), await enter('admin')]
    expect(await startOver(undefined, database.db)).toBe(0)
    expect(await startOver('made-up', database.db)).toBe(0)
    expect(await startOver(mine.tokenHash, database.db)).toBe(1)
    expect(await readVisitor(mine.tokenHash, database.db)).toBeUndefined()
    expect(await rows(sql`select sandbox_id from users union select sandbox_id from sessions union select id from sandboxes order by 1`)).toEqual(
      [{ sandbox_id: templateId }, { sandbox_id: theirs.sandboxId }].toSorted((a, b) => a.sandbox_id.localeCompare(b.sandbox_id)),
    )
    expect((await who(theirs.tokenHash))?.role).toBe('admin')
  })
})
