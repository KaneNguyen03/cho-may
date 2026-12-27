import { randomUUID } from 'node:crypto'
import { mkdtempSync, rmSync, utimesSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { sql } from 'drizzle-orm'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test, vi } from 'vitest'
import { named } from '../../../evals/golden/uploads/make.mjs'
import { writeTemplate } from '../../../seed/run.mjs'
import { removeExpired } from '../data/sandbox'
import { claimUpload, readUpload, settleUpload } from '../data/uploads'
import { enterAs, readVisitor, startOver } from '../data/users'
import { migratedDatabase, noDatabase } from '../db/testing'
import { theStore, type Store } from './store'
import { receive, sweep } from './upload'

const held = vi.hoisted(() => ({ db: undefined as unknown }))
vi.mock('../db/client', () => ({ getDb: () => held.db }))

describe.skipIf(noDatabase)('the files of photographs, in a database that holds the template', { timeout: 120_000 }, () => {
  let database: Awaited<ReturnType<typeof migratedDatabase>>
  let folder: string
  let store: Store
  let photo: Buffer
  let visitors = 0
  const queued = async () => (await database.db.execute<{ pathname: string }>(sql`select pathname from upload_removals order by 1`)).rows.map((row) => row.pathname)
  const stored = async () => (await store.list()).map((each) => each.pathname).toSorted()
  const aged = (pathname: string, hours: number) => utimesSync(join(folder, pathname), new Date(), new Date(Date.now() - hours * 3_600_000))

  async function sellerWith(photos: number) {
    const { session } = await enterAs(undefined, 'seller', `203.0.113.${++visitors}`, database.db)
    const actor = session && (await readVisitor(session.tokenHash, database.db))?.actor
    if (!session || !actor) throw new Error('no sandbox for the test')
    const ids = []
    for (let sent = 0; sent < photos; sent++) ids.push((await receive(actor, photo, store)).upload ?? '')
    return { actor, tokenHash: session.tokenHash, ids, files: ids.map((id) => `${actor.sandboxId}/${id}.webp`).toSorted() }
  }

  beforeAll(async () => {
    database = await migratedDatabase()
    held.db = database.db
    await writeTemplate(database.url)
    photo = await named('webp')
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
    rmSync(folder, { recursive: true, force: true })
  })

  test('a sandbox that is started over leaves its files queued by the database, the next sweep removes exactly those, and another sandbox keeps its own', async () => {
    const [mine, theirs] = [await sellerWith(2), await sellerWith(2)]
    expect(await startOver(mine.tokenHash, database.db)).toBe(1)
    expect(await queued()).toEqual(mine.files)
    expect(await stored()).toEqual([...mine.files, ...theirs.files].toSorted())
    expect(await sweep({}, store)).toEqual({ files: 2, orphans: 0 })
    expect([await queued(), await stored()]).toEqual([[], theirs.files])
    for (const upload of theirs.ids) expect(await readUpload(theirs.actor.sandboxId, { upload }, database.db)).toHaveProperty('pathname')
    expect(await sweep({}, store)).toEqual({ files: 0, orphans: 0 })
  })

  test('a sandbox that expires is removed by the clean-up, and its files by the sweep that follows', async () => {
    const [ended, alive] = [await sellerWith(3), await sellerWith(1)]
    await database.db.execute(sql`update sandboxes set expires_at = now() - interval '1 second' where id = ${ended.actor.sandboxId}`)
    expect(await removeExpired(database.db)).toMatchObject({ sandboxes: 1 })
    expect(await sweep({ orphans: true }, store)).toEqual({ files: 3, orphans: 0 })
    expect([await queued(), await stored()]).toEqual([[], alive.files])
  })

  test('a removal that fails leaves every file queued, and the next sweep removes them', async () => {
    const gone = await sellerWith(2)
    await startOver(gone.tokenHash, database.db)
    const failing = { ...store, remove: () => Promise.reject(new Error('the photo store could not remove files: ETIMEDOUT')) }
    await expect(sweep({}, failing)).rejects.toThrow('the photo store could not remove files: ETIMEDOUT')
    expect([await queued(), await stored()]).toEqual([gone.files, gone.files])
    expect(await sweep({}, store)).toEqual({ files: 2, orphans: 0 })
    expect([await queued(), await stored()]).toEqual([[], []])
  })

  test('whatever the queue names, a file that a row holds is never removed, and a name this site did not make is passed over', async () => {
    const alive = await sellerWith(2)
    await database.db.execute(sql`insert into upload_removals (pathname) values (${alive.files[0]}), ('../../etc/passwd'), (${`${randomUUID()}/${randomUUID()}.webp`})`)
    expect(await sweep({}, store)).toEqual({ files: 3, orphans: 0 })
    expect([await queued(), await stored()]).toEqual([[], alive.files])
  })

  test('a claim that is given back queues the name it held, though no file was written under it', async () => {
    const { actor } = await sellerWith(0)
    const { upload, pathname } = await claimUpload(actor, database.db)
    expect(await settleUpload(actor, { upload }, database.db)).toEqual({ upload })
    expect(await queued()).toEqual([pathname])
    expect(await sweep({}, store)).toEqual({ files: 1, orphans: 0 })
  })

  test('an orphan, a file no row holds, is found by listing the store and removed once it is an hour old; a newer one and a file with a row are left', async () => {
    const alive = await sellerWith(1)
    const [old, fresh] = [`${randomUUID()}/${randomUUID()}.webp`, `${alive.actor.sandboxId}/${randomUUID()}.webp`]
    await store.put(old, photo)
    await store.put(fresh, photo)
    aged(old, 2)
    aged(alive.files[0], 30)
    expect(await sweep({}, store)).toEqual({ files: 0, orphans: 0 })
    expect(await sweep({ orphans: true }, store)).toEqual({ files: 0, orphans: 1 })
    expect(await stored()).toEqual([alive.files[0], fresh].toSorted())
    aged(fresh, 1.1)
    expect(await sweep({ orphans: true }, store)).toEqual({ files: 0, orphans: 1 })
    expect(await stored()).toEqual(alive.files)
  })

  test('a queue longer than one batch is emptied by one sweep, a batch at a time: 450 names leave in three removals, and a sweep stops after 25 batches', async () => {
    await database.db.execute(sql`insert into upload_removals (pathname, queued_at) select gen_random_uuid() || '/' || gen_random_uuid() || '.webp', now() - make_interval(secs => n) from generate_series(1, 450) n`)
    const batches: number[] = []
    const counting = { ...store, remove: async (pathnames: string[]) => void batches.push(pathnames.length) }
    expect([await sweep({}, counting), batches, await queued()]).toEqual([{ files: 450, orphans: 0 }, [200, 200, 50], []])
    await database.db.execute(sql`insert into upload_removals (pathname) select gen_random_uuid() || '/' || gen_random_uuid() || '.webp' from generate_series(1, 5200)`)
    expect([await sweep({}, counting), (await queued()).length]).toEqual([{ files: 5_000, orphans: 0 }, 200])
  })

  test('with no store there is nothing to sweep, and the database is not asked', async () => {
    vi.stubEnv('UPLOAD_DIR', undefined)
    const asked = vi.spyOn(database.db, 'select')
    expect(await sweep({ orphans: true })).toEqual({ files: 0, orphans: 0 })
    expect(asked).not.toHaveBeenCalled()
    asked.mockRestore()
  })
})
