import { and, asc, desc, eq, gt, inArray, not, sql, type SQL } from 'drizzle-orm'
import type { NodePgQueryResultHKT } from 'drizzle-orm/node-postgres'
import type { PgDatabase } from 'drizzle-orm/pg-core'
import { z } from 'zod'
import { fold, foldQuery, longestQuery } from '../../domain/text'
import { hashPassword, verifyPassword } from '../auth/passwords'
import { issueToken } from '../auth/session'
import { getDb } from '../db/client'
import type * as schema from '../db/schema'
import { sandboxes, sessions, shops, userRole, userStatus, users } from '../db/schema'
import { administering, longestDetail, record } from './audit'
import { addressKey, secretKey, withinLimit } from './limits'
import { createSandbox, Refusal, unlessRefused } from './sandbox'
import { fieldsOf, line } from './shops'

type Database = PgDatabase<NodePgQueryResultHKT, typeof schema>

export type Role = (typeof userRole.enumValues)[number]
export type Actor = { sandboxId: string; userId: string; role: Role; shopId: string | null }
export type Visitor = { sandboxId: string; expiresAt: Date; secondsLeft: number; name?: string; demo?: boolean; actor?: Actor }
export type Session = { token: string; tokenHash: string; sandboxId: string; expiresAt: Date }
export type Refused = 'address' | 'hour' | 'full' | 'unavailable' | 'invalid' | 'limit' | 'busy' | 'taken' | 'wrong' | 'suspended'
export type Answer = { session?: Session; refused?: Refused; fields?: string[] }

const roles = z.enum(userRole.enumValues)
const email = z.string().trim().toLowerCase().max(254).pipe(z.email())
const credentials = z.object({ email, password: z.string().min(1).max(128) })
const registration = z.object({ name: z.string().trim().min(1).max(60).regex(/^\P{Cc}*$/u), email, password: z.string().min(8).max(128) })

const open = and(not(sandboxes.isTemplate), gt(sandboxes.expiresAt, sql`now()`))
const current = (tokenHash: string) => and(eq(sessions.tokenHash, tokenHash), gt(sessions.expiresAt, sql`now()`))

export async function readVisitor(tokenHash: string, db: Database = getDb()): Promise<Visitor | undefined> {
  const [found] = await db
    .select({
      sandboxId: sessions.sandboxId,
      expiresAt: sessions.expiresAt,
      secondsLeft: sql<number>`extract(epoch from ${sandboxes.expiresAt} - now())::int`,
      userId: users.id,
      role: users.role,
      name: users.displayName,
      demo: users.isDemo,
      shopId: shops.id,
    })
    .from(sessions)
    .innerJoin(sandboxes, and(eq(sandboxes.id, sessions.sandboxId), open))
    .leftJoin(users, and(eq(users.sandboxId, sessions.sandboxId), eq(users.id, sessions.userId), eq(users.status, 'active')))
    .leftJoin(shops, and(eq(shops.sandboxId, users.sandboxId), eq(shops.ownerId, users.id)))
    .where(current(tokenHash))
  if (!found) return undefined
  const { sandboxId, expiresAt, secondsLeft, userId, role, name, demo, shopId } = found
  if (!userId || !role) return { sandboxId, expiresAt, secondsLeft }
  return { sandboxId, expiresAt, secondsLeft, name: name ?? undefined, demo: demo ?? false, actor: { sandboxId, userId, role, shopId } }
}

async function sandboxOf(db: Database, tokenHash: string | undefined) {
  if (!tokenHash) return undefined
  const [mine] = await db
    .select({ sandboxId: sessions.sandboxId })
    .from(sessions)
    .innerJoin(sandboxes, and(eq(sandboxes.id, sessions.sandboxId), open))
    .where(current(tokenHash))
  return mine?.sandboxId
}

async function endSession(db: Database, tokenHash: string, sandboxId: string) {
  const ended = await db.delete(sessions).where(and(current(tokenHash), eq(sessions.sandboxId, sandboxId))).returning({ sandboxId: sessions.sandboxId })
  return ended.length === 1
}

async function startSession(db: Database, sandboxId: string, who: SQL | null): Promise<Session | undefined> {
  const [sandbox] = await db.select({ ends: sandboxes.expiresAt }).from(sandboxes).where(and(eq(sandboxes.id, sandboxId), open))
  if (!sandbox?.ends) return undefined
  const { token, tokenHash } = issueToken(sandbox.ends)
  const signedIn = sql`${sandboxes} join ${users} on ${users.sandboxId} = ${sandboxes.id} and ${users.status} = 'active' and ${who}`
  const kept = await db.execute<{ ends: number }>(sql`
    insert into ${sessions} (token_hash, sandbox_id, user_id, expires_at)
    select ${tokenHash}::text, ${sandboxes.id}, ${who ? sql`${users.id}` : sql`null::uuid`}, ${sandboxes.expiresAt}
    from ${who ? signedIn : sql`${sandboxes}`}
    where ${sandboxes.id} = ${sandboxId} and ${open}
    returning (extract(epoch from expires_at) * 1000)::float8 as ends`)
  return kept.rows[0] && { token, tokenHash, sandboxId, expiresAt: new Date(kept.rows[0].ends) }
}

async function swapSession(db: Database, from: string | undefined, sandboxId: string, who: SQL | null, otherwise: Refused): Promise<Answer> {
  return unlessRefused<Answer, Refused>(db, async (tx) => {
    if (from && !(await endSession(tx, from, sandboxId))) throw new Refusal('unavailable')
    const session = await startSession(tx, sandboxId, who)
    if (!session) throw new Refusal(otherwise)
    return { session }
  })
}

async function newSandbox(db: Database, address: string) {
  const made = await createSandbox(address, db)
  if ('refused' in made) throw new Refusal(made.refused)
  return made.id
}

export async function enterAs(tokenHash: string | undefined, asked: unknown, address: string, db: Database = getDb()): Promise<Answer> {
  const wanted = roles.safeParse(asked)
  if (!wanted.success) return { refused: 'invalid' }
  const mine = await sandboxOf(db, tokenHash)
  if (mine && !(await withinLimit(db, 'session', mine))) return { refused: 'limit' }
  return unlessRefused<Answer, Refused>(db, async (tx) => {
    const demoUser = sql`${users.isDemo} and ${users.role} = ${wanted.data}`
    const answer = await swapSession(tx, mine && tokenHash, mine ?? (await newSandbox(tx, address)), demoUser, 'unavailable')
    const locked = and(eq(users.sandboxId, mine ?? ''), eq(users.isDemo, true), eq(users.role, wanted.data), eq(users.status, 'suspended'))
    if (answer.refused === 'unavailable' && mine && (await tx.$count(users, locked)) > 0) throw new Refusal('suspended')
    if (answer.refused) throw new Refusal(answer.refused)
    return answer
  })
}

export async function signOut(tokenHash: string | undefined, db: Database = getDb()): Promise<Answer> {
  const sandboxId = await sandboxOf(db, tokenHash)
  if (!sandboxId) return {}
  return (await withinLimit(db, 'session', sandboxId)) ? swapSession(db, tokenHash, sandboxId, null, 'unavailable') : { refused: 'limit' }
}

export async function startOver(tokenHash: string | undefined, db: Database = getDb()) {
  if (!tokenHash) return 0
  const mine = db.select({ id: sessions.sandboxId }).from(sessions).where(current(tokenHash))
  const gone = await db.delete(sandboxes).where(and(open, inArray(sandboxes.id, mine))).returning({ id: sandboxes.id })
  return gone.length
}

export async function signIn(tokenHash: string | undefined, typed: unknown, address: string, db: Database = getDb()): Promise<Answer> {
  const asked = credentials.safeParse(typed)
  const sandboxId = asked.success ? await sandboxOf(db, tokenHash) : undefined
  if (!asked.success || !sandboxId) return { refused: 'wrong' }
  const account = `${sandboxId}:${secretKey(`email:${asked.data.email}`)}`
  const within = [await withinLimit(db, 'signIn', addressKey(address)), await withinLimit(db, 'signIn', account)]
  if (within.includes(false)) return { refused: 'limit' }
  if (!(await withinLimit(db, 'passwordWork', 'everyone'))) return { refused: 'busy' }
  const [user] = await db
    .select({ id: users.id, passwordHash: users.passwordHash })
    .from(users)
    .where(and(eq(users.sandboxId, sandboxId), sql`lower(${users.email}) = ${asked.data.email}`, eq(users.status, 'active')))
  const right = await verifyPassword(asked.data.password, user?.passwordHash)
  if (!user || !right) return { refused: 'wrong' }
  return swapSession(db, tokenHash, sandboxId, sql`${users.id} = ${user.id}`, 'wrong')
}

export async function register(tokenHash: string | undefined, typed: unknown, address: string, db: Database = getDb()): Promise<Answer> {
  const asked = registration.safeParse(typed)
  if (!asked.success) return { refused: 'invalid', fields: [...new Set(asked.error.issues.map((issue) => String(issue.path[0])))] }
  let sandboxId = await sandboxOf(db, tokenHash)
  let entered: Answer | undefined
  if (!sandboxId) {
    entered = await enterAs(undefined, 'buyer', address, db)
    if (!entered.session) return entered
    sandboxId = entered.session.sandboxId
  }
  const from = entered?.session?.tokenHash ?? tokenHash
  if (!(await withinLimit(db, 'register', sandboxId))) return { ...entered, refused: 'limit' }
  if (!(await withinLimit(db, 'passwordWork', 'everyone'))) return { ...entered, refused: 'busy' }
  const passwordHash = await hashPassword(asked.data.password)
  const { name, email } = asked.data
  const made = await db.execute<{ id: string }>(sql`
    insert into ${users} (sandbox_id, email, password_hash, display_name, role)
    select ${sandboxes.id}, ${email}::text, ${passwordHash}::text, ${name}::text, 'buyer' from ${sandboxes} where ${sandboxes.id} = ${sandboxId} and ${open}
    on conflict do nothing returning id`)
  if (!made.rows[0]) return { ...entered, refused: 'taken' }
  const answer = await swapSession(db, from, sandboxId, sql`${users.id} = ${made.rows[0].id}`, 'unavailable')
  return answer.session ? answer : { ...entered, ...answer }
}

export type UserStatus = (typeof userStatus.enumValues)[number]
export type UserRefusal = 'invalid' | 'missing' | 'limit' | 'self' | 'state' | 'spent'
export type UserAnswer = { user?: string; status?: UserStatus; refused?: UserRefusal; fields?: string[] }

export const usersToAPage = 10
const listing = z.object({ q: z.string().max(longestQuery * 8).optional(), status: z.enum(userStatus.enumValues).optional(), page: z.number().int().min(1).max(1_000).optional() })
const asTheDatabaseReadsIt = z.uuid().transform((id) => id.toLowerCase())
const suspension = z.object({ user: asTheDatabaseReadsIt, reason: line(longestDetail) })
const reactivation = z.object({ user: asTheDatabaseReadsIt })

/**
 * The accounts of the actor's own sandbox, newest first, ten to a page, with how many are active and how many suspended. Given words, only the accounts whose name or email holds them,
 * compared without accents; given a state, only those in it; a page past the last is the last. A sandbox holds its eight seeded accounts and at most 120 registered in its day, so all are read at once.
 * Anyone who is not an admin of that sandbox is answered "missing".
 */
export async function readUsers(actor: Actor | undefined, typed: unknown = {}, db: Database = getDb()) {
  const wanted = listing.safeParse(typed)
  if (actor?.role !== 'admin' || !wanted.success) return { users: [], counts: { active: 0, suspended: 0 }, held: 0, found: 0, page: 1, pages: 1, refused: 'missing' as const }
  const all = await db
    .select({ id: users.id, name: users.displayName, email: users.email, role: users.role, status: users.status, demo: users.isDemo, joined: users.createdAt, shop: shops.name, picture: shops.picture })
    .from(users)
    .leftJoin(shops, and(eq(shops.sandboxId, users.sandboxId), eq(shops.ownerId, users.id)))
    .where(and(eq(users.sandboxId, actor.sandboxId), administering(actor)))
    .orderBy(desc(users.createdAt), asc(users.id))
  const sought = foldQuery(wanted.data.q ?? '')
  const matching = all.filter((each) => fold(`${each.name} ${each.email}`).includes(sought))
  const counts = { active: matching.filter((each) => each.status === 'active').length, suspended: matching.filter((each) => each.status === 'suspended').length }
  const listed = matching.filter((each) => !wanted.data.status || each.status === wanted.data.status)
  const pages = Math.max(1, Math.ceil(listed.length / usersToAPage))
  const page = Math.min(wanted.data.page ?? 1, pages)
  const shown = listed.slice((page - 1) * usersToAPage, page * usersToAPage).map((each) => ({ ...each, self: each.id === actor.userId }))
  return { users: shown, counts, held: all.length, found: listed.length, page, pages }
}

async function moveUser(actor: Actor, user: string, to: UserStatus, detail: string | null, db: Database): Promise<UserAnswer> {
  if (!(await withinLimit(db, 'admin', actor.sandboxId))) return { refused: 'limit' }
  return unlessRefused<UserAnswer, UserRefusal>(db, async (tx) => {
    await tx.execute(sql`select 1 from ${sandboxes} where ${sandboxes.id} = ${actor.sandboxId} for key share`)
    const theUser = and(eq(users.sandboxId, actor.sandboxId), eq(users.id, user))
    const found = await tx.execute<{ status: UserStatus }>(sql`select ${users.status} as status from ${users} where ${theUser} for no key update`)
    if (!found.rows[0]) throw new Refusal('missing')
    if (found.rows[0].status === to) throw new Refusal('state')
    await record(tx, actor, { action: to === 'suspended' ? 'user_suspended' : 'user_reactivated', targetType: 'user', targetId: user, detail })
    await tx.update(sessions).set({ userId: null }).where(and(eq(sessions.sandboxId, actor.sandboxId), eq(sessions.userId, user)))
    await tx.update(users).set({ status: to }).where(theUser)
    return { user, status: to }
  })
}

/**
 * An admin suspends an account of their own sandbox, with the reason they typed: it is signed out at once and cannot sign in until an admin reactivates it.
 * Never their own account, so a sandbox always keeps an admin who can act: an id is compared as the database reads it, whatever case it was written in. To anyone who is not an admin of that sandbox every account is "missing".
 * One transaction, here and for a reactivation: the sandbox, then the account's row, then, in `record`, the sandbox's own row, which is the order every transaction takes them in.
 * Every session of the account is left in its sandbox with nobody signed in, both ways, so a token never comes back to life with the account. Its cart, its orders and its shop stay as they are.
 */
export async function suspendUser(actor: Actor | undefined, typed: unknown, db: Database = getDb()): Promise<UserAnswer> {
  if (actor?.role !== 'admin') return { refused: 'missing' }
  const asked = suspension.safeParse(typed)
  if (!asked.success) return { refused: 'invalid', fields: fieldsOf(asked.error) }
  if (asked.data.user === actor.userId) return { refused: 'self' }
  return moveUser(actor, asked.data.user, 'suspended', asked.data.reason, db)
}

/** An admin lets a suspended account of their own sandbox sign in again. To anyone who is not an admin of that sandbox every account is "missing". */
export async function reactivateUser(actor: Actor | undefined, typed: unknown, db: Database = getDb()): Promise<UserAnswer> {
  if (actor?.role !== 'admin') return { refused: 'missing' }
  const asked = reactivation.safeParse(typed)
  if (!asked.success) return { refused: 'invalid', fields: fieldsOf(asked.error) }
  return moveUser(actor, asked.data.user, 'active', null, db)
}
