import { sql, type SQL } from 'drizzle-orm'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test, vi } from 'vitest'
import { writeTemplate } from '../../../seed/run.mjs'
import { template, templateId } from '../../../seed/template.mjs'
import { migratedDatabase, noDatabase } from '../db/testing'
import { auditToAPage, readAudit } from './audit'
import { adminActionsPerSandbox, limits } from './limits'
import { enterAs, reactivateUser, readUsers, readVisitor, startOver, suspendUser } from './users'

const [buyerId, sellerId] = template.users.map((user) => user.id)
const refusedBy = (constraint: string) => ({ cause: { constraint } })

describe.skipIf(noDatabase)('the audit log and the list of accounts, in a database that holds the template', { timeout: 120_000 }, () => {
  let database: Awaited<ReturnType<typeof migratedDatabase>>
  let visitors = 0
  const rows = async <Row>(query: SQL) => (await database.db.execute(query)).rows as Row[]
  const mine = (sandboxId: string) => sql`sandbox_id = ${sandboxId} and id not in (select id from audit_log where sandbox_id = ${templateId})`
  const written = async (sandboxId: string) => (await rows<{ held: number }>(sql`select count(*)::int as held from audit_log where ${mine(sandboxId)}`))[0].held
  const statusOf = (sandboxId: string, user: string) => rows(sql`select status from users where sandbox_id = ${sandboxId} and id = ${user}`)

  async function asAdmin() {
    const { session } = await enterAs(undefined, 'admin', `203.0.113.${++visitors}`, database.db)
    const actor = session && (await readVisitor(session.tokenHash, database.db))?.actor
    if (!session || !actor) throw new Error('no admin for the test')
    return { session, actor }
  }
  const fill = (sandboxId: string, lines: number) =>
    database.db.execute(sql`insert into audit_log (sandbox_id, actor_id, action, target_type, target_id, at) select ${sandboxId}::uuid, ${template.users[2].id}, 'user_suspended', 'user', ${buyerId}, now() - make_interval(secs => n) from generate_series(1, ${lines}::int) n`)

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

  test('a line is written in the transaction of the change it records: when the line cannot be written, the account stays as it was', async () => {
    const { actor } = await asAdmin()
    await database.db.execute(sql`alter table audit_log add constraint no_line_for_this_test check (action <> 'user_suspended') not valid`)
    try {
      await expect(suspendUser(actor, { user: buyerId, reason: 'Không ghi được' }, database.db)).rejects.toMatchObject(refusedBy('no_line_for_this_test'))
      expect([await statusOf(actor.sandboxId, buyerId), await written(actor.sandboxId)]).toEqual([[{ status: 'active' }], 0])
    } finally {
      await database.db.execute(sql`alter table audit_log drop constraint no_line_for_this_test`)
    }
    expect(await suspendUser(actor, { user: buyerId, reason: 'Ghi được' }, database.db)).toMatchObject({ status: 'suspended' })
    expect(await written(actor.sandboxId)).toBe(1)
  })

  test('a line of a sandbox is only ever added: the database refuses to change it, remove it or move it into the template; it goes with its sandbox, and the seed may rewrite the template\'s own', async () => {
    const { session, actor } = await asAdmin()
    await suspendUser(actor, { user: buyerId, reason: 'Thử khóa' }, database.db)
    const theirs = sql`audit_log where ${mine(actor.sandboxId)}`
    for (const change of [sql`update audit_log set detail = 'viết lại' where ${mine(actor.sandboxId)}`, sql`delete from ${theirs}`, sql`update audit_log set sandbox_id = ${templateId} where ${mine(actor.sandboxId)}`, sql`update audit_log set sandbox_id = ${actor.sandboxId}, id = gen_random_uuid() where sandbox_id = ${templateId}`])
      await expect(database.db.execute(change)).rejects.toMatchObject(refusedBy('audit_log_only_added'))
    expect(await written(actor.sandboxId)).toBe(1)
    expect(await startOver(session.tokenHash, database.db)).toBe(1)
    expect(await rows(sql`select sandbox_id from audit_log group by 1`)).toEqual([{ sandbox_id: templateId }])
    await database.db.execute(sql`update audit_log set detail = 'bản mẫu' where sandbox_id = ${templateId}`)
    await writeTemplate(database.url)
    expect(await rows(sql`select detail from audit_log where sandbox_id = ${templateId} and detail = 'bản mẫu'`)).toEqual([])
  })

  test('a line holds who, what, which row and when, and no secret: only ids, an action, and the reason as the admin typed it, tidied', async () => {
    const { session, actor } = await asAdmin()
    await suspendUser(actor, { user: buyerId, reason: '<b>Lý do</b>\u202e có mã' }, database.db)
    const [line] = await rows<Record<string, unknown>>(sql`select * from audit_log where ${mine(actor.sandboxId)}`)
    expect(line).toEqual({ sandbox_id: actor.sandboxId, id: expect.any(String), actor_id: actor.userId, action: 'user_suspended', target_type: 'user', target_id: buyerId, detail: '<b>Lý do</b> có mã', at: expect.any(String) })
    expect(JSON.stringify(line)).not.toContain(session.tokenHash)
  })

  test('the thirty-first change of a minute is refused for that sandbox and allowed in another, and a sandbox writes 60 lines in its life, its seeded history not counted', async () => {
    const [{ actor }, { actor: other }] = [await asAdmin(), await asAdmin()]
    await database.db.execute(sql`insert into rate_limits (key, window_start, count) select ${`admin:${actor.sandboxId}`}, to_timestamp((floor(extract(epoch from now()) / 60) + n) * 60), ${limits.admin.max}::int from generate_series(0, 1) n`)
    expect(await suspendUser(actor, { user: buyerId, reason: 'Quá nhanh' }, database.db)).toEqual({ refused: 'limit' })
    expect(await suspendUser(other, { user: buyerId, reason: 'Bản demo khác' }, database.db)).toMatchObject({ status: 'suspended' })
    await database.db.execute(sql`delete from rate_limits`)
    await fill(actor.sandboxId, adminActionsPerSandbox - 1)
    expect(await suspendUser(actor, { user: buyerId, reason: 'Dòng cuối cùng' }, database.db)).toMatchObject({ status: 'suspended' })
    expect([await reactivateUser(actor, { user: buyerId }, database.db), await suspendUser(actor, { user: sellerId, reason: 'Hết dòng' }, database.db)]).toEqual([{ refused: 'spent' }, { refused: 'spent' }])
    expect([await statusOf(actor.sandboxId, buyerId), await statusOf(actor.sandboxId, sellerId), await written(actor.sandboxId)]).toEqual([[{ status: 'suspended' }], [{ status: 'active' }], adminActionsPerSandbox])
  })

  test('the log is read newest first, twenty to a page, with the seeded history last; a page past the last is empty, and a page that is no page is refused', async () => {
    const { actor } = await asAdmin()
    await fill(actor.sandboxId, auditToAPage + 1)
    const [first, second, past] = [await readAudit(actor, {}, database.db), await readAudit(actor, { page: 2 }, database.db), await readAudit(actor, { page: 9 }, database.db)]
    expect([first.held, first.entries.length, second.entries.length, past.entries]).toEqual([auditToAPage + 5, auditToAPage, 5, []])
    expect(first.entries.map((entry) => entry.at.getTime())).toEqual(first.entries.map((entry) => entry.at.getTime()).toSorted((a, b) => b - a))
    expect(second.entries.slice(1).map((entry) => [entry.action, entry.target, entry.detail])).toEqual(template.audit_log.toReversed().map((line) => [line.action, template.users.find((user) => user.id === line.target_id)?.display_name, line.detail]))
    for (const page of [0, 1.5, 1_001, '2', null]) expect(await readAudit(actor, { page }, database.db), String(page)).toMatchObject({ entries: [], refused: 'missing' })
  })

  test('the accounts are listed newest first with the shop a seller owns, found by name or email without accents, by state and by page, and what is typed reaches no statement as anything but a value', async () => {
    const { actor } = await asAdmin()
    await database.db.execute(sql`insert into users (sandbox_id, email, display_name, role, created_at) select ${actor.sandboxId}::uuid, 'khach' || n || '@chomay.example', 'Khách Đặng ' || n, 'buyer', now() + make_interval(secs => n) from generate_series(1, 5) n`)
    await suspendUser(actor, { user: buyerId, reason: 'Thử khóa' }, database.db)
    const all = await readUsers(actor, {}, database.db)
    expect([all.held, all.found, all.pages, all.counts, all.users.length, all.users[0].name]).toEqual([13, 13, 2, { active: 12, suspended: 1 }, 10, 'Khách Đặng 5'])
    expect((await readUsers(actor, { page: 7 }, database.db)).users.map((user) => user.email)).toEqual(['cay@chomay.example', 'moc@chomay.example', 'giay@chomay.example'])
    expect((await readUsers(actor, { q: 'KHACH dang' }, database.db)).users).toHaveLength(5)
    expect((await readUsers(actor, { q: 'nguoi mua', status: 'suspended' }, database.db)).users).toEqual([expect.objectContaining({ id: buyerId, name: 'Người mua thử', email: 'mua@chomay.example', role: 'buyer', status: 'suspended', demo: true, self: false, shop: null })])
    expect((await readUsers(actor, { q: 'ban@chomay' }, database.db)).users).toEqual([expect.objectContaining({ role: 'seller', shop: 'Mây Tre Lá', picture: 'gio-may' })])
    expect((await readUsers(actor, { q: 'quantri' }, database.db)).users).toEqual([expect.objectContaining({ self: true })])
    for (const q of ["' or 1=1 --", "'; drop table users; --", 'x'.repeat(480)]) expect((await readUsers(actor, { q }, database.db)).users, q).toEqual([])
    for (const q of ['%', '_', '\\']) expect((await readUsers(actor, { q }, database.db)).found, q).toBe(13)
    for (const typed of [{ q: 'x'.repeat(481) }, { status: 'deleted' }, { page: 0 }, { q: 5 }, null]) expect(await readUsers(actor, typed, database.db), JSON.stringify(typed)).toMatchObject({ users: [], refused: 'missing' })
  })
})
