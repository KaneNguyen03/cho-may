import { randomUUID } from 'node:crypto'
import { sql, type SQL } from 'drizzle-orm'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test, vi } from 'vitest'
import { writeTemplate } from '../../../seed/run.mjs'
import { template, templateId } from '../../../seed/template.mjs'
import { mostUses } from '../../domain/voucher'
import { heldUntilAllWait, migratedDatabase, noDatabase } from '../db/testing'
import { readAudit } from './audit'
import { addToCart } from './cart'
import { placeOrder } from './checkout'
import { adminActionsPerSandbox, limits, vouchersPerSandbox } from './limits'
import { readOrders } from './orders'
import { createSandbox } from './sandbox'
import type { Actor } from './users'
import { changeVoucher, readAllVouchers, readVouchers } from './vouchers'

const hat = 'non-la-co-dan-tay'
const home = { recipient: 'Trần Thị Mây', phone: '0123 456 789', line: '7 ngõ Chợ Mây', province: 'Huế' }
const aDay = 86_400_000
const dayInVietnam = (later = 0) => new Date(Date.now() + 7 * 3_600_000 + later * aDay).toISOString().slice(0, 10)
const tenPerCent = { do: 'create', code: 'TET2027', kind: 'percent', value: 10, maxDiscountVnd: 15_000, minSpendVnd: 100_000, usageLimit: 2, starts: dayInVietnam(), ends: dayInVietnam() }
const seeded = template.vouchers.map((voucher) => voucher.code)

describe.skipIf(noDatabase)('an admin and the codes of their sandbox, in a database that holds the template', { timeout: 120_000 }, () => {
  let database: Awaited<ReturnType<typeof migratedDatabase>>
  let visitors = 0
  const rows = async <Row>(query: SQL) => (await database.db.execute(query)).rows as Row[]
  const change = (actor: Actor | undefined, typed: unknown) => changeVoucher(actor, typed, database.db)
  const lines = async (admin: Actor) => (await readAudit(admin, {}, database.db)).entries.map(({ action, target, detail }) => ({ action, target, detail }))
  const everyRowOf = (sandboxId: string) =>
    rows(sql`select 'v' as t, to_jsonb(v) as row from vouchers v where sandbox_id = ${sandboxId} union all select 'a', to_jsonb(a) from audit_log a where sandbox_id = ${sandboxId} order by 1, 2`)
  const lockWaits = async (most: number) => {
    for (let asked = 0; asked < 400 && (await rows(sql`select 1 from pg_stat_activity where datname = current_database() and wait_event_type = 'Lock'`)).length < most; asked++) await new Promise((resolve) => setTimeout(resolve, 25))
  }
  const kept = async (sandboxId: string, code: string) => (await rows<{ used_count: number; active: boolean }>(sql`select used_count, active from vouchers where sandbox_id = ${sandboxId} and code = ${code}`))[0]

  async function market() {
    const made = await createSandbox(`198.51.${Math.floor(++visitors / 250)}.${visitors % 250}`, database.db)
    if ('refused' in made) throw new Error(`refused: ${made.refused}`)
    const who = (user: number, role: Actor['role'], shop?: number): Actor => ({ sandboxId: made.id, userId: template.users[user - 1].id, role, shopId: shop ? template.shops[shop - 1].id : null })
    return { sandboxId: made.id, buyer: who(1, 'buyer'), seller: who(2, 'seller', 1), admin: who(3, 'admin') }
  }
  async function bought(buyer: Actor, code: string) {
    expect(await addToCart(buyer, { product: hat, quantity: 2 }, database.db)).toHaveProperty('quantity')
    return placeOrder(buyer, { key: randomUUID(), payment: 'cod', address: home, code }, database.db)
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

  test('a code an admin makes is kept in capitals, on from the first instant of its first day in Vietnam to the last of its last, and a buyer of that sandbox uses it at once: the checkout takes off what the rules of the domain give, the log names the code, and the template has none of it', async () => {
    const { sandboxId, buyer, admin } = await market()
    expect(await change(admin, { ...tenPerCent, code: ' tet2027 ' })).toEqual({ code: 'TET2027' })
    const [stored] = await rows<Record<string, unknown>>(sql`select kind, value, max_discount_vnd, min_spend_vnd, usage_limit, used_count, active, to_char(starts_at at time zone 'Asia/Ho_Chi_Minh', 'YYYY-MM-DD HH24:MI:SS') as starts, to_char(ends_at at time zone 'Asia/Ho_Chi_Minh', 'YYYY-MM-DD HH24:MI:SS') as ends from vouchers where sandbox_id = ${sandboxId} and code = 'TET2027'`)
    expect(stored).toEqual({ kind: 'percent', value: 10, max_discount_vnd: 15_000, min_spend_vnd: 100_000, usage_limit: 2, used_count: 0, active: true, starts: `${dayInVietnam()} 00:00:00`, ends: `${dayInVietnam(1)} 00:00:00` })
    const held = await readAllVouchers(admin, database.db)
    expect(held.vouchers.find((voucher) => voucher.code === 'TET2027')).toMatchObject({ kind: 'percent', value: 10, maxDiscountVnd: 15_000, minSpendVnd: 100_000, usageLimit: 2, usedCount: 0, active: true, closed: null })
    expect([held.vouchers.map((voucher) => voucher.code).toSorted(), held.room, held.today]).toEqual([[...seeded, 'TET2027'].toSorted(), vouchersPerSandbox - seeded.length - 1, dayInVietnam()])
    expect((await readVouchers(buyer, database.db)).vouchers.map((voucher) => voucher.code)).toContain('TET2027')
    const { checkout } = await bought(buyer, 'tet2027')
    expect((await readOrders(buyer, { checkout: checkout?.id }, database.db)).orders[0]).toMatchObject({ code: 'TET2027', subtotalVnd: 190_000, discountVnd: 15_000 })
    expect([await kept(sandboxId, 'TET2027'), (await readVouchers(buyer, database.db)).vouchers.map((voucher) => voucher.code)]).toEqual([{ used_count: 1, active: true }, expect.not.arrayContaining(['TET2027'])])
    expect((await lines(admin))[0]).toEqual({ action: 'voucher_created', target: 'TET2027', detail: null })
    expect(await change(admin, { ...tenPerCent, code: 'GIAM5K', kind: 'fixed', value: 5_000, maxDiscountVnd: null, minSpendVnd: 0, usageLimit: mostUses, ends: dayInVietnam(30) })).toEqual({ code: 'GIAM5K' })
    expect(await rows(sql`select code from vouchers where sandbox_id = ${templateId} order by code`)).toEqual(seeded.toSorted().map((code) => ({ code })))
  })

  test.each([
    [{ code: 'ab' }, 'code'],
    [{ code: 'TẾT2027' }, 'code'],
    [{ code: 'A'.repeat(21) }, 'code'],
    [{ kind: 'bogof' }, 'kind'],
    [{ value: 0 }, 'value'],
    [{ value: 101 }, 'value'],
    [{ value: 7.5 }, 'value'],
    [{ value: '10' }, 'value'],
    [{ value: Number.NaN }, 'value'],
    [{ maxDiscountVnd: 0 }, 'maxDiscountVnd'],
    [{ kind: 'fixed', value: 20_000 }, 'maxDiscountVnd'],
    [{ minSpendVnd: -1 }, 'minSpendVnd'],
    [{ usageLimit: 0 }, 'usageLimit'],
    [{ usageLimit: mostUses + 1 }, 'usageLimit'],
    [{ starts: 'hôm nay' }, 'starts'],
    [{ ends: dayInVietnam(-1) }, 'ends'],
    [{ ends: '2027-02-31x' }, 'ends'],
    [{ starts: '2027-13-45' }, 'starts'],
    [{ starts: '2027-02-30', ends: '2027-03-31' }, 'starts'],
    [{ ends: '2027-04-31' }, 'ends'],
    [{ starts: '0000-01-01' }, 'starts'],
    [{ starts: '0001-01-01' }, 'starts'],
    [{ ends: '9999-12-31' }, 'ends'],
    [{ ends: '2100-01-01' }, 'ends'],
  ])('a new code with %j is refused by its field %j, and nothing is written', async (changed, field) => {
    const { sandboxId, admin } = await market()
    const before = await everyRowOf(sandboxId)
    expect(await change(admin, { ...tenPerCent, ...changed })).toEqual({ refused: 'invalid', fields: [field] })
    expect(await everyRowOf(sandboxId)).toEqual(before)
  })

  test('a code that is switched off is refused at the next checkout and leaves the buyer\'s list, whoever made it; switched off twice it is refused as "state", one that is none is missing, and no two codes of a sandbox share a name, whatever the case', async () => {
    const { sandboxId, buyer, admin } = await market()
    expect(await change(admin, tenPerCent)).toEqual({ code: 'TET2027' })
    expect([await change(admin, { do: 'disable', code: 'tet2027' }), await change(admin, { do: 'disable', code: 'MAY10' })]).toEqual([{ code: 'TET2027' }, { code: 'MAY10' }])
    expect([await kept(sandboxId, 'TET2027'), await kept(sandboxId, 'MAY10')]).toEqual([{ used_count: 0, active: false }, { used_count: 0, active: false }])
    expect([await bought(buyer, 'TET2027'), await placeOrder(buyer, { key: randomUUID(), payment: 'cod', address: home, code: 'MAY10' }, database.db)]).toEqual([{ refused: 'voucher' }, { refused: 'voucher' }])
    expect((await readVouchers(buyer, database.db)).vouchers.map((voucher) => voucher.code)).toEqual(['GIAM20K', 'TET7'])
    expect((await readAllVouchers(admin, database.db)).vouchers.filter((voucher) => voucher.closed === 'inactive').map((voucher) => voucher.code).toSorted()).toEqual(['MAY10', 'TET2027'])
    expect((await lines(admin)).slice(0, 2).map((line) => [line.action, line.detail])).toEqual([['voucher_disabled', null], ['voucher_disabled', null]])
    const before = await everyRowOf(sandboxId)
    expect([await change(admin, { do: 'disable', code: 'MAY10' }), await change(admin, { do: 'disable', code: 'KHONGCO' }), await change(admin, { do: 'disable', code: 'x' })]).toEqual([{ refused: 'state' }, { refused: 'missing' }, { refused: 'invalid', fields: ['code'] }])
    expect([await change(admin, tenPerCent), await change(admin, { ...tenPerCent, code: 'may10' })]).toEqual([{ refused: 'taken' }, { refused: 'taken' }])
    expect(await everyRowOf(sandboxId)).toEqual(before)
  })

  test('a checkout that holds a code while an admin switches it off, each held until both wait: the one that holds the code first is finished, so a checkout under way keeps its discount and one that came second is refused', async () => {
    const [{ sandboxId, buyer, admin }, later] = [await market(), await market()]
    expect(await addToCart(buyer, { product: hat, quantity: 2 }, database.db)).toHaveProperty('quantity')
    const paying = await heldUntilAllWait<object>(database.url, [() => placeOrder(buyer, { key: randomUUID(), payment: 'cod', address: home, code: 'MAY10' }, database.db), async () => (await lockWaits(1), change(admin, { do: 'disable', code: 'MAY10' }))], 'checkouts')
    expect(paying).toEqual([expect.objectContaining({ checkout: expect.anything() }), { code: 'MAY10' }])
    expect(await kept(sandboxId, 'MAY10')).toEqual({ used_count: 1, active: false })
    expect(await addToCart(later.buyer, { product: hat, quantity: 2 }, database.db)).toHaveProperty('quantity')
    const switching = await heldUntilAllWait<object>(database.url, [() => change(later.admin, { do: 'disable', code: 'MAY10' }), async () => (await lockWaits(1), placeOrder(later.buyer, { key: randomUUID(), payment: 'cod', address: home, code: 'MAY10' }, database.db))], 'audit_log')
    expect(switching).toEqual([{ code: 'MAY10' }, { refused: 'voucher' }])
    expect(await kept(later.sandboxId, 'MAY10')).toEqual({ used_count: 0, active: false })
  })

  test('a sandbox holds a bounded number of codes: with one place left, two that are made at the same moment, each held until both wait, leave one made and one refused as "full"; and of two with one name made at the same moment one is refused as "taken"', async () => {
    const { sandboxId, admin } = await market()
    const answers = await heldUntilAllWait<object>(database.url, [() => change(admin, tenPerCent), () => change(admin, { ...tenPerCent, value: 20 })], 'audit_log')
    expect(answers.toSorted((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b)))).toEqual([{ code: 'TET2027' }, { refused: 'taken' }])
    await database.db.execute(sql`insert into vouchers (sandbox_id, code, kind, value, starts_at, ends_at, usage_limit) select ${sandboxId}::uuid, 'THEM' || n, 'fixed', 1000, now(), now() + interval '1 day', 1 from generate_series(1, ${vouchersPerSandbox - seeded.length - 2}::int) n`)
    expect((await readAllVouchers(admin, database.db)).room).toBe(1)
    const last = await heldUntilAllWait<object>(database.url, [() => change(admin, { ...tenPerCent, code: 'CUOI1' }), () => change(admin, { ...tenPerCent, code: 'CUOI2' })], 'audit_log')
    expect(last.toSorted((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b)))).toEqual([{ code: expect.stringMatching(/^CUOI[12]$/) }, { refused: 'full' }])
    expect([(await readAllVouchers(admin, database.db)).room, await rows(sql`select count(*)::int as held from vouchers where sandbox_id = ${sandboxId}`)]).toEqual([0, [{ held: vouchersPerSandbox }]])
    expect(await change(admin, { ...tenPerCent, code: 'THEMNUA' })).toEqual({ refused: 'full' })
  })

  test('to every caller who does not administer this sandbox now, each code is missing and the list is empty; past the lines a sandbox writes in its life and past the thirty admin changes of a minute every change is refused; and nothing is written', async () => {
    const [{ sandboxId, buyer, seller, admin }, elsewhere] = [await market(), await market()]
    expect(await change(admin, tenPerCent)).toEqual({ code: 'TET2027' })
    const [{ id: suspended }] = await rows<{ id: string }>(sql`insert into users (sandbox_id, email, display_name, role, status) values (${sandboxId}, 'bi-khoa@chomay.example', 'Quản trị bị khóa', 'admin', 'suspended') returning id`)
    const ended = (await market()).admin
    await database.db.execute(sql`update sandboxes set expires_at = now() - interval '1 second' where id = ${ended.sandboxId}`)
    const changes = (caller: Actor | undefined) => [{ ...tenPerCent, code: 'KHONGDUOC' }, { do: 'disable', code: 'MAY10' }].map((typed) => change(caller, typed))
    const before = [await everyRowOf(sandboxId), await everyRowOf(elsewhere.sandboxId), await everyRowOf(templateId)]
    expect(await change(elsewhere.admin, { do: 'disable', code: 'TET2027' })).toEqual({ refused: 'missing' })
    for (const caller of [buyer, seller, { ...admin, userId: suspended }, ended, { ...admin, sandboxId: templateId }, { ...seller, role: 'admin' as const }, undefined]) {
      expect(await Promise.all(changes(caller)), JSON.stringify(caller)).toEqual(Array(2).fill({ refused: 'missing' }))
      expect((await readAllVouchers(caller, database.db)).vouchers, JSON.stringify(caller)).toEqual([])
    }
    expect([await everyRowOf(sandboxId), await everyRowOf(elsewhere.sandboxId), await everyRowOf(templateId)]).toEqual(before)
    await database.db.execute(sql`insert into audit_log (sandbox_id, actor_id, action, target_type, target_id) select ${sandboxId}::uuid, ${admin.userId}, 'user_suspended', 'user', ${admin.userId} from generate_series(1, ${adminActionsPerSandbox - 1}::int)`)
    const spent = await everyRowOf(sandboxId)
    expect([await change(admin, { ...tenPerCent, code: 'QUAGIOIHAN' }), await change(admin, { do: 'disable', code: 'MAY10' })]).toEqual([{ refused: 'spent' }, { refused: 'spent' }])
    await database.db.execute(sql`select pg_sleep(case when extract(second from now()) > 50 then 61 - extract(second from now()) else 0 end)`)
    await database.db.execute(sql`insert into rate_limits (key, window_start, count) values (${`admin:${sandboxId}`}, date_trunc('minute', now()), ${limits.admin.max}) on conflict (key, window_start) do update set count = excluded.count`)
    expect(await Promise.all(changes(admin))).toEqual(Array(2).fill({ refused: 'limit' }))
    expect(await everyRowOf(sandboxId)).toEqual(spent)
  })
})
