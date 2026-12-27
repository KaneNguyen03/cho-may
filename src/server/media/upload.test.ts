import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { sql } from 'drizzle-orm'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test, vi } from 'vitest'
import { cases, named } from '../../../evals/golden/uploads/make.mjs'
import { writeTemplate } from '../../../seed/run.mjs'
import { limits, uploadsPerSandbox, withinLimit } from '../data/limits'
import { attemptUpload, claimUpload, pathnameOf, readUpload, settleUpload } from '../data/uploads'
import { enterAs, readVisitor, type Actor } from '../data/users'
import { migratedDatabase, noDatabase } from '../db/testing'
import { kindOf } from './image'
import { theStore, type Store } from './store'
import { receive } from './upload'

const held = vi.hoisted(() => ({ db: undefined as unknown }))
vi.mock('../db/client', () => ({ getDb: () => held.db }))

type Case = { name: string; expect: string | object; refusedWhile?: string }
const golden: Case[] = cases

describe.skipIf(noDatabase)('a photograph a seller sends, in a database that holds the template', { timeout: 120_000 }, () => {
  let database: Awaited<ReturnType<typeof migratedDatabase>>
  let folder: string
  let store: Store
  let photo: Buffer
  let visitors = 0
  const rows = async <Row>(query: ReturnType<typeof sql>) => (await database.db.execute(query)).rows as Row[]
  const uploadsOf = (sandboxId: string) => rows<{ id: string; place: number; pathname: string; bytes: number | null; width: number | null; height: number | null; owner_id: string }>(sql`select * from uploads where sandbox_id = ${sandboxId} order by place`)
  const dayCount = async () => (await rows<{ count: number }>(sql`select count from rate_limits where key = 'uploadOverall:everyone'`))[0]?.count ?? 0
  const stored = async () => (await store.list()).map((each) => each.pathname).toSorted()

  async function enter(role = 'seller'): Promise<Actor> {
    const { session } = await enterAs(undefined, role, `203.0.113.${++visitors}`, database.db)
    const actor = session && (await readVisitor(session.tokenHash, database.db))?.actor
    if (!actor) throw new Error('no sandbox for the test')
    return actor
  }

  beforeAll(async () => {
    database = await migratedDatabase()
    held.db = database.db
    await writeTemplate(database.url)
    photo = await named('jpeg-with-a-location')
  }, 60_000)
  afterAll(() => database?.close())
  beforeEach(async () => {
    folder = mkdtempSync(join(tmpdir(), 'uploads-'))
    vi.stubEnv('IP_HASH_SECRET', 'a-secret-for-tests-only-0123456789')
    vi.stubEnv('UPLOAD_DIR', folder)
    store = theStore() as Store
    await database.db.execute(sql`delete from rate_limits`)
    await database.db.execute(sql`delete from sandboxes where not is_template`)
    await database.db.execute(sql`delete from upload_removals`)
  })
  afterEach(() => {
    vi.unstubAllEnvs()
    vi.restoreAllMocks()
    rmSync(folder, { recursive: true, force: true })
  })

  test('is stored once, written again as WebP under a name made here, and its row says what was stored and whose it is', async () => {
    const seller = await enter()
    const { upload, refused } = await receive(seller, photo, store)
    expect(refused).toBeUndefined()
    const [row] = await uploadsOf(seller.sandboxId)
    expect(row).toMatchObject({ id: upload, owner_id: seller.userId, place: 1, pathname: pathnameOf(seller.sandboxId, upload ?? ''), width: 320, height: 240 })
    const kept = Buffer.from((await store.read(row.pathname)) ?? [])
    expect([kindOf(kept), kept.length, kept.includes('EXIF'), kept.equals(photo)]).toEqual(['webp', row.bytes, false, false])
    expect(await stored()).toEqual([row.pathname])
    expect(await dayCount()).toBe(1)
    expect(await readUpload(seller.sandboxId, { upload }, database.db)).toEqual({ pathname: row.pathname })
  })

  test('is not found from another sandbox, by nobody, before it is stored, under an id that is not one, and once its sandbox has ended', async () => {
    const [seller, stranger] = [await enter(), await enter('admin')]
    const { upload } = await receive(seller, photo, store)
    const claimed = await claimUpload(seller, database.db)
    for (const [sandboxId, asked] of [[stranger.sandboxId, upload], [undefined, upload], [seller.sandboxId, claimed.upload], [seller.sandboxId, 'khong-phai-id'], [seller.sandboxId, `${upload}'--`]] as const)
      expect(await readUpload(sandboxId, { upload: asked }, database.db), `${sandboxId} ${asked}`).toBeUndefined()
    await database.db.execute(sql`update sandboxes set expires_at = now() - interval '1 second' where id = ${seller.sandboxId}`)
    expect(await readUpload(seller.sandboxId, { upload }, database.db)).toBeUndefined()
  })

  test.each(golden.filter((each) => typeof each.expect === 'string').map((each) => [each.name, each.expect] as const))('the golden file %s is refused as "%s" and leaves no row, no file and no count of the day', async (name, refusal) => {
    const seller = await enter()
    expect(await receive(seller, await named(name), store)).toEqual({ refused: refusal })
    expect([await uploadsOf(seller.sandboxId), await stored()]).toEqual([[], []])
    expect(await dayCount(), 'a file that is not stored is not counted in the day').toBe(0)
  })

  test('with uploads off, or with no store, nothing is looked at and nothing is asked of the database', async () => {
    const seller = await enter()
    const asked = vi.spyOn(database.db, 'transaction')
    vi.stubEnv('UPLOADS', 'off')
    expect(await receive(seller, photo, store)).toEqual({ refused: 'off' })
    vi.stubEnv('UPLOADS', undefined)
    vi.stubEnv('UPLOAD_DIR', undefined)
    expect(await receive(seller, photo)).toEqual({ refused: 'off' })
    expect(asked).not.toHaveBeenCalled()
    expect([await uploadsOf(seller.sandboxId), await stored(), await dayCount()]).toEqual([[], [], 0])
  })

  test('a sandbox holds six: the seventh is refused before it is decoded and spends nothing of the day', async () => {
    const seller = await enter()
    for (let sent = 0; sent < uploadsPerSandbox; sent++) expect(await receive(seller, photo, store)).toHaveProperty('upload')
    expect(await receive(seller, photo, store)).toEqual({ refused: 'full' })
    expect((await uploadsOf(seller.sandboxId)).map((row) => row.place)).toEqual([1, 2, 3, 4, 5, 6])
    expect([(await stored()).length, await dayCount()]).toEqual([6, 6])
  })

  test('twelve sent at the same moment leave six, each in a place of its own, and six refusals', async () => {
    const seller = await enter()
    const answers = await Promise.all(Array.from({ length: 12 }, () => receive(seller, photo, store)))
    expect(answers.filter((answer) => answer.upload).length).toBe(6)
    expect(answers.filter((answer) => !answer.upload)).toEqual(Array(6).fill({ refused: 'full' }))
    expect((await uploadsOf(seller.sandboxId)).map((row) => row.place)).toEqual([1, 2, 3, 4, 5, 6])
    expect((await stored()).length).toBe(6)
  })

  test('the day takes fifty from everyone together: the next is refused before it is decoded, and takes no place', async () => {
    const seller = await enter()
    for (let taken = 0; taken < limits.uploadOverall.max; taken++) await withinLimit(database.db, 'uploadOverall', 'everyone')
    expect(await receive(seller, photo, store)).toEqual({ refused: 'limit' })
    expect([await uploadsOf(seller.sandboxId), await stored(), await dayCount()]).toEqual([[], [], limits.uploadOverall.max])
  })

  test('only a seller with a shop takes a place: a buyer, an admin, nobody and a seller of a sandbox that has ended take none', async () => {
    const [buyer, admin, seller] = [await enter('buyer'), await enter('admin'), await enter()]
    expect([await receive(buyer, photo, store), await receive(admin, photo, store), await receive(undefined, photo, store)]).toEqual([{ refused: 'role' }, { refused: 'role' }, { refused: 'nobody' }])
    await database.db.execute(sql`update sandboxes set expires_at = now() - interval '1 second' where id = ${seller.sandboxId}`)
    expect(await receive(seller, photo, store)).toEqual({ refused: 'missing' })
    expect([await stored(), await dayCount()]).toEqual([[], 0])
  })

  test('a store that fails gives the place back, and the failure is logged by its kind alone', async () => {
    const seller = await enter()
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    const failing = { ...store, put: () => Promise.reject(new Error('the photo store could not store a file: ENOSPC')) }
    expect(await receive(seller, photo, failing)).toEqual({ refused: 'unavailable' })
    expect(log.mock.calls).toEqual([['upload: the photo store could not store a file: ENOSPC']])
    expect([await uploadsOf(seller.sandboxId), await dayCount()], 'the place and the count of the day are both given back').toEqual([[], 0])
    expect(await receive(seller, photo, store)).toHaveProperty('upload')
    expect((await uploadsOf(seller.sandboxId)).map((row) => row.place)).toEqual([1])
  })

  test('one sandbox cannot spend everyone\'s day: thirty files damaged inside, each refused in the decoder, leave the day\'s count at zero and every place free', async () => {
    const [seller, other] = [await enter(), await enter()]
    const damaged = await named('png-with-damaged-data')
    for (let sent = 0; sent < 30; sent++) expect(await receive(seller, damaged, store)).toEqual({ refused: 'broken' })
    expect([await uploadsOf(seller.sandboxId), await stored(), await dayCount()]).toEqual([[], [], 0])
    expect(await receive(other, photo, store)).toHaveProperty('upload')
  })

  test('a sandbox tries thirty times an hour, counted before a byte is read, and another sandbox is not held up; a buyer and nobody are not counted', async () => {
    const [seller, other, buyer] = [await enter(), await enter(), await enter('buyer')]
    const tries = async () => (await rows<{ count: number }>(sql`select count from rate_limits where key = ${`uploadAttempt:${seller.sandboxId}`}`))[0]?.count ?? 0
    for (let tried = 0; tried < limits.uploadAttempt.max; tried++) expect(await attemptUpload(seller, database.db)).toEqual({})
    expect([await attemptUpload(seller, database.db), await attemptUpload(seller, database.db)]).toEqual([{ refused: 'busy' }, { refused: 'busy' }])
    expect([await attemptUpload(other, database.db), await attemptUpload(buyer, database.db), await attemptUpload(undefined, database.db)]).toEqual([{}, { refused: 'role' }, { refused: 'nobody' }])
    expect([await tries(), (await rows(sql`select 1 from rate_limits where key like 'uploadAttempt:%'`)).length]).toEqual([limits.uploadAttempt.max + 2, 2])
  })

  test('a claim left unfinished by a function that died is given up when its sandbox claims again two minutes later: its place, its count of the day, and its name queued for removal', async () => {
    const seller = await enter()
    const [died, inFlight] = [await claimUpload(seller, database.db), await claimUpload(seller, database.db)]
    await database.db.execute(sql`update uploads set created_at = now() - interval '3 minutes' where id = ${died.upload}`)
    const next = await claimUpload(seller, database.db)
    expect((await uploadsOf(seller.sandboxId)).map((row) => [row.id, row.place])).toEqual([[next.upload, 1], [inFlight.upload, 2]])
    expect(await dayCount()).toBe(2)
    expect(await rows(sql`select pathname from upload_removals`)).toEqual([{ pathname: died.pathname }])
  })

  test('a claim is ended by its own seller only, once, and a stored photograph is never changed', async () => {
    const [seller, admin, stranger] = [await enter(), await enter('admin'), await enter()]
    const { upload } = await claimUpload(seller, database.db)
    const measured = { upload, stored: { bytes: 10, width: 4, height: 3 } }
    for (const other of [admin, stranger, undefined]) expect(await settleUpload(other, measured, database.db)).toHaveProperty('refused')
    for (const wrong of [{ upload: 'x' }, { upload, stored: { bytes: 0, width: 4, height: 3 } }, { upload, stored: { bytes: 10 } }, null]) expect(await settleUpload(seller, wrong, database.db)).toEqual({ refused: 'invalid' })
    expect(await settleUpload(seller, measured, database.db)).toEqual({ upload })
    expect(await settleUpload(seller, { upload, stored: { bytes: 99, width: 9, height: 9 } }, database.db)).toEqual({ refused: 'missing' })
    expect(await settleUpload(seller, { upload }, database.db)).toEqual({ refused: 'missing' })
    expect(await uploadsOf(seller.sandboxId)).toMatchObject([{ id: upload, bytes: 10, width: 4, height: 3 }])
  })

  test('a browser that holds the photograph costs no count; a fetch is counted for its sandbox, sixty an hour, and a sandbox past its own count spends none of everyone\'s', async () => {
    const [seller, other] = [await enter(), await enter()]
    const [{ upload }, theirs] = [await receive(seller, photo, store), await receive(other, photo, store)]
    const counts = async () => Object.fromEntries((await rows<{ key: string; count: number }>(sql`select key, count from rate_limits where key like 'media%'`)).map((each) => [each.key.split(':')[0], each.count]))
    for (let asked = 0; asked < 3; asked++) expect(await readUpload(seller.sandboxId, { upload, cached: true }, database.db)).toHaveProperty('pathname')
    expect(await counts()).toEqual({})
    for (let fetched = 0; fetched < limits.media.max; fetched++) expect(await readUpload(seller.sandboxId, { upload }, database.db)).toHaveProperty('pathname')
    for (let over = 0; over < 5; over++) expect(await readUpload(seller.sandboxId, { upload }, database.db)).toEqual({ refused: 'limit' })
    expect(await counts()).toEqual({ media: limits.media.max + 5, mediaOverall: limits.media.max })
    expect(await readUpload(other.sandboxId, { upload: theirs.upload }, database.db)).toHaveProperty('pathname')
    await database.db.execute(sql`update rate_limits set count = ${limits.mediaOverall.max} where key = 'mediaOverall:everyone'`)
    expect(await readUpload(other.sandboxId, { upload: theirs.upload }, database.db)).toEqual({ refused: 'limit' })
    expect(await readUpload(other.sandboxId, { upload: theirs.upload, cached: true }, database.db)).toHaveProperty('pathname')
  })
})
