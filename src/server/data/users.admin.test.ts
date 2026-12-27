import { randomUUID } from 'node:crypto'
import { sql, type SQL } from 'drizzle-orm'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test, vi } from 'vitest'
import { writeTemplate } from '../../../seed/run.mjs'
import { template, templateId } from '../../../seed/template.mjs'
import { verifyPassword } from '../auth/passwords'
import { issueToken } from '../auth/session'
import { heldUntilAllWait, migratedDatabase, noDatabase } from '../db/testing'
import { readAudit } from './audit'
import { enterAs, reactivateUser, readUsers, readVisitor, register, signIn, suspendUser, type Actor } from './users'

vi.mock('../auth/passwords', async (original) => {
  const real = await original<typeof import('../auth/passwords')>()
  return { ...real, hashPassword: (password: string) => real.hashPassword(password, { N: 1_024, r: 8, p: 1 }), verifyPassword: vi.fn(real.verifyPassword) }
})

const password = 'mật khẩu dài 12'
const second = { name: 'Người mua thứ hai', email: 'hai@chomay.example', password }
const [buyerId, , adminId] = template.users.map((user) => user.id)

describe.skipIf(noDatabase)('an admin and the accounts of their sandbox, in a database that holds the template', { timeout: 120_000 }, () => {
  let database: Awaited<ReturnType<typeof migratedDatabase>>
  let visitors = 0
  const rows = async <Row>(query: SQL) => (await database.db.execute(query)).rows as Row[]
  const address = () => `203.0.113.${++visitors}`
  const who = async (tokenHash: string) => (await readVisitor(tokenHash, database.db))?.actor
  const kept = () => rows(sql`select to_jsonb(u) as row from users u union all select to_jsonb(s) from sessions s union all select to_jsonb(a) from audit_log a where a.sandbox_id <> ${templateId} order by 1`)

  async function asAdmin(from?: string) {
    const { session } = await enterAs(from, 'admin', address(), database.db)
    const actor = session && (await who(session.tokenHash))
    if (!session || !actor) throw new Error('no admin for the test')
    return { session, actor }
  }
  async function sessionOf(sandboxId: string, user: string) {
    const { tokenHash } = issueToken(new Date(Date.now() + 3_600_000))
    await database.db.execute(sql`insert into sessions (token_hash, sandbox_id, user_id, expires_at) select ${tokenHash}::text, id, ${user}::uuid, expires_at from sandboxes where id = ${sandboxId}`)
    return tokenHash
  }
  const secondAdmin = async (sandboxId: string): Promise<Actor> => {
    const [{ id }] = await rows<{ id: string }>(sql`insert into users (sandbox_id, email, display_name, role) values (${sandboxId}, 'hai-quan-tri@chomay.example', 'Quản trị thứ hai', 'admin') returning id`)
    return { sandboxId, userId: id, role: 'admin', shopId: null }
  }

  beforeAll(async () => {
    database = await migratedDatabase()
    await writeTemplate(database.url)
  }, 60_000)
  afterAll(() => database?.close())
  beforeEach(async () => {
    vi.stubEnv('IP_HASH_SECRET', 's'.repeat(40))
    await database.db.execute(sql`delete from rate_limits`)
    await database.db.execute(sql`delete from sandboxes where not is_template`)
  })
  afterEach(() => void vi.unstubAllEnvs())

  test('a suspended account is signed out at once in every browser that held it, keeps its cart, and cannot take its role again; reactivated, it enters again, and no old token comes back to life', async () => {
    const { actor } = await asAdmin()
    const held = [await sessionOf(actor.sandboxId, buyerId), await sessionOf(actor.sandboxId, buyerId)]
    await database.db.execute(sql`insert into cart_items (sandbox_id, user_id, product_id, quantity) select sandbox_id, ${buyerId}, id, 2 from products where sandbox_id = ${actor.sandboxId} limit 1`)
    expect((await who(held[0]))?.role).toBe('buyer')
    expect(await suspendUser(actor, { user: buyerId, reason: '  Thử\u200b khóa \n tài khoản  ' }, database.db)).toEqual({ user: buyerId, status: 'suspended' })
    for (const token of held) expect(await readVisitor(token, database.db)).toEqual({ sandboxId: actor.sandboxId, expiresAt: expect.any(Date), secondsLeft: expect.any(Number) })
    expect(await rows(sql`select user_id from sessions where token_hash in (${held[0]}, ${held[1]})`)).toEqual([{ user_id: null }, { user_id: null }])
    expect(await rows(sql`select quantity from cart_items where sandbox_id = ${actor.sandboxId}`)).toEqual([{ quantity: 2 }])
    expect(await enterAs(held[0], 'buyer', address(), database.db)).toEqual({ refused: 'suspended' })
    expect(await reactivateUser(actor, { user: buyerId }, database.db)).toEqual({ user: buyerId, status: 'active' })
    expect(await who(held[1])).toBeUndefined()
    const back = await enterAs(held[0], 'buyer', address(), database.db)
    expect((await who(back.session?.tokenHash ?? ''))?.userId).toBe(buyerId)
    const { entries } = await readAudit(actor, {}, database.db)
    expect(entries.slice(0, 2)).toEqual([
      { id: expect.any(String), action: 'user_reactivated', detail: null, at: expect.any(Date), by: 'Quản trị thử', target: 'Người mua thử', targetEmail: 'mua@chomay.example' },
      { id: expect.any(String), action: 'user_suspended', detail: 'Thử khóa tài khoản', at: expect.any(Date), by: 'Quản trị thử', target: 'Người mua thử', targetEmail: 'mua@chomay.example' },
    ])
    expect(Math.abs(entries[0].at.getTime() - Date.now())).toBeLessThan(60_000)
  })

  test('signing in to a suspended account gets the answer of a wrong password after the same work, and signs in once it is reactivated', async () => {
    const registered = await register(undefined, second, address(), database.db)
    const [{ id }] = await rows<{ id: string }>(sql`select id from users where email = ${second.email}`)
    const { session, actor } = await asAdmin(registered.session?.tokenHash)
    expect(await suspendUser(actor, { user: id, reason: 'Thử khóa' }, database.db)).toMatchObject({ status: 'suspended' })
    vi.mocked(verifyPassword).mockClear()
    const typed = { email: second.email, password }
    expect([await signIn(session.tokenHash, typed, address(), database.db), await signIn(session.tokenHash, { ...typed, password: 'sai' }, address(), database.db)]).toEqual([{ refused: 'wrong' }, { refused: 'wrong' }])
    expect(vi.mocked(verifyPassword).mock.calls).toEqual([[password, undefined], ['sai', undefined]])
    expect((await who(session.tokenHash))?.role).toBe('admin')
    expect(await reactivateUser(actor, { user: id }, database.db)).toMatchObject({ status: 'active' })
    const signedIn = await signIn(session.tokenHash, typed, address(), database.db)
    expect((await who(signedIn.session?.tokenHash ?? ''))?.userId).toBe(id)
  })

  test.each([
    [{ user: adminId, reason: 'Tự khóa' }, { refused: 'self' }],
    [{ user: 'không phải id', reason: 'x' }, { refused: 'invalid', fields: ['user'] }],
    [{ user: buyerId }, { refused: 'invalid', fields: ['reason'] }],
    [{ user: buyerId, reason: ' \u200b\n ' }, { refused: 'invalid', fields: ['reason'] }],
    [{ user: buyerId, reason: 'ầ'.repeat(201) }, { refused: 'invalid', fields: ['reason'] }],
    [{ user: randomUUID(), reason: 'Không có ai' }, { refused: 'missing' }],
    [null, { refused: 'invalid', fields: ['undefined'] }],
  ])('a suspension of %j is answered %j, and nothing is written', async (typed, answer) => {
    const { actor } = await asAdmin()
    const before = await kept()
    expect(await suspendUser(actor, typed, database.db)).toEqual(answer)
    expect(await kept()).toEqual(before)
  })

  test('an admin whose id holds letters cannot suspend themselves by writing it in capitals, which the database reads as the same id', async () => {
    const { actor } = await asAdmin()
    const other = await secondAdmin(actor.sandboxId)
    await database.db.execute(sql`update users set id = 'abcdefab-cdef-4abc-8def-abcdefabcdef' where sandbox_id = ${other.sandboxId} and id = ${other.userId}`)
    const lettered = { ...other, userId: 'abcdefab-cdef-4abc-8def-abcdefabcdef' }
    const before = await kept()
    expect(await suspendUser(lettered, { user: lettered.userId.toUpperCase(), reason: 'Tự khóa bằng chữ hoa' }, database.db)).toEqual({ refused: 'self' })
    expect(await kept()).toEqual(before)
    expect(await suspendUser(actor, { user: lettered.userId.toUpperCase(), reason: 'Khóa người khác' }, database.db)).toEqual({ user: lettered.userId, status: 'suspended' })
  })

  test('an account already in the state asked for, an account only another sandbox has, and every caller who does not administer this sandbox now are refused, and nothing is written', async () => {
    const [{ actor }, elsewhere] = [await asAdmin(), await register(undefined, second, address(), database.db)]
    const [{ id: theirs }] = await rows<{ id: string }>(sql`select id from users where email = ${second.email}`)
    const other = await secondAdmin(actor.sandboxId)
    expect(await suspendUser(actor, { user: other.userId, reason: 'Khóa quản trị thứ hai' }, database.db)).toMatchObject({ status: 'suspended' })
    const ended = (await asAdmin()).actor
    const before = await kept()
    await database.db.execute(sql`update sandboxes set expires_at = now() - interval '1 second' where id = ${ended.sandboxId}`)
    expect(await reactivateUser(actor, { user: buyerId }, database.db)).toEqual({ refused: 'state' })
    expect(await suspendUser(actor, { user: other.userId, reason: 'Lần nữa' }, database.db)).toEqual({ refused: 'state' })
    expect(await suspendUser(actor, { user: theirs, reason: 'Của bản demo khác' }, database.db)).toEqual({ refused: 'missing' })
    for (const caller of [other, ended, { ...actor, sandboxId: templateId }, { ...actor, role: 'seller' as const }, undefined]) {
      expect(await suspendUser(caller, { user: buyerId, reason: 'Không được phép' }, database.db), JSON.stringify(caller)).toEqual({ refused: 'missing' })
      expect(await reactivateUser(caller, { user: other.userId }, database.db)).toEqual({ refused: 'missing' })
      expect([(await readUsers(caller, {}, database.db)).users, (await readAudit(caller, {}, database.db)).entries]).toEqual([[], []])
    }
    expect(await kept()).toEqual(before)
    expect((await who(elsewhere.session?.tokenHash ?? ''))?.userId).toBe(theirs)
  })

  test('two admins who suspend each other at the same moment: one is suspended, the other is refused, and the sandbox keeps an admin', async () => {
    const { actor } = await asAdmin()
    const other = await secondAdmin(actor.sandboxId)
    const answers = await heldUntilAllWait(database.url, [() => suspendUser(actor, { user: other.userId, reason: 'A khóa B' }, database.db), () => suspendUser(other, { user: actor.userId, reason: 'B khóa A' }, database.db)], 'audit_log')
    expect(answers.map((answer) => JSON.stringify(answer)).toSorted()).toEqual(['{"refused":"missing"}', expect.stringContaining('"status":"suspended"')])
    expect(await rows(sql`select count(*)::int as acting from users where sandbox_id = ${actor.sandboxId} and role = 'admin' and status = 'active'`)).toEqual([{ acting: 1 }])
    expect(await rows(sql`select count(*)::int as lines from audit_log where sandbox_id = ${actor.sandboxId} and id not in (select id from audit_log where sandbox_id = ${templateId})`)).toEqual([{ lines: 1 }])
  })
})
