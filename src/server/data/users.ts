import { and, eq, gt, inArray, not, sql, type SQL } from 'drizzle-orm'
import type { NodePgQueryResultHKT } from 'drizzle-orm/node-postgres'
import type { PgDatabase } from 'drizzle-orm/pg-core'
import { z } from 'zod'
import { hashPassword, verifyPassword } from '../auth/passwords'
import { issueToken } from '../auth/session'
import { getDb } from '../db/client'
import type * as schema from '../db/schema'
import { sandboxes, sessions, shops, userRole, users } from '../db/schema'
import { addressKey, secretKey, withinLimit } from './limits'
import { createSandbox, Refusal, unlessRefused } from './sandbox'

type Database = PgDatabase<NodePgQueryResultHKT, typeof schema>

export type Role = (typeof userRole.enumValues)[number]
export type Actor = { sandboxId: string; userId: string; role: Role; shopId: string | null }
export type Visitor = { sandboxId: string; expiresAt: Date; secondsLeft: number; name?: string; demo?: boolean; actor?: Actor }
export type Session = { token: string; tokenHash: string; sandboxId: string; expiresAt: Date }
export type Refused = 'address' | 'hour' | 'full' | 'unavailable' | 'invalid' | 'limit' | 'busy' | 'taken' | 'wrong'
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
  return unlessRefused<Answer, Refused>(db, async (tx) => {
    const demoUser = sql`${users.isDemo} and ${users.role} = ${wanted.data}`
    const mine = await sandboxOf(tx, tokenHash)
    const answer = await swapSession(tx, mine && tokenHash, mine ?? (await newSandbox(tx, address)), demoUser, 'unavailable')
    if (answer.refused) throw new Refusal(answer.refused)
    return answer
  })
}

export async function signOut(tokenHash: string | undefined, db: Database = getDb()): Promise<Answer> {
  const sandboxId = await sandboxOf(db, tokenHash)
  return sandboxId ? swapSession(db, tokenHash, sandboxId, null, 'unavailable') : {}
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
