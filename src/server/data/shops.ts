import { randomInt } from 'node:crypto'
import { and, count, eq, sql } from 'drizzle-orm'
import type { NodePgQueryResultHKT } from 'drizzle-orm/node-postgres'
import type { PgDatabase } from 'drizzle-orm/pg-core'
import { z } from 'zod'
import { products as seeded } from '../../../seed/products.mjs'
import { template } from '../../../seed/template.mjs'
import { canShopTransition, type ProductStatus, type ShopStatus } from '../../domain/states'
import { fold, tidyText } from '../../domain/text'
import { getDb } from '../db/client'
import type * as schema from '../db/schema'
import { products, sandboxes, shops, users } from '../db/schema'
import { provinces } from './address'
import { shopping } from './cart'
import { shopsPerSandbox, withinLimit } from './limits'
import { Refusal, unlessRefused } from './sandbox'
import type { Actor } from './users'

type Database = PgDatabase<NodePgQueryResultHKT, typeof schema>

export type ShopRefusal = 'invalid' | 'nobody' | 'role' | 'limit' | 'missing' | 'state' | 'full'
export type OwnShop = { slug: string; name: string; description: string; province: string; picture: string | null; status: ShopStatus }
export type OwnShopAnswer = { shop?: OwnShop; counts: Partial<Record<ProductStatus, number>>; soldOut: number; refused?: 'nobody' | 'role' }
export type ShopAnswer = { shop?: string; refused?: ShopRefusal; fields?: string[] }

export const longest = { shopName: 40, shopDescription: 300, title: 80, description: 500 }
export const library = seeded.map(({ photo, alt }) => ({ photo, alt }))
const inLibrary = new Set(library.map((each) => each.photo))
const seededSlugs = new Set([...template.shops, ...template.products].map((row) => row.slug))
const letters = 'abcdefghijklmnopqrstuvwxyz0123456789'

/** One photograph of the licensed library, by its name there. Nothing a browser sends is stored as a picture unless the library lists it. */
export const fromLibrary = z.string().max(40).refine((photo) => inLibrary.has(photo))

/** One line a stranger typed, tidied by src/domain before it is measured: 1 to `most` characters. */
export const line = (most: number) => z.string().max(most * 8).transform(tidyText).pipe(z.string().min(1).max(most))

export const fieldsOf = (error: z.ZodError) => [...new Set(error.issues.map((issue) => String(issue.path[0])))]

const profile = z.object({ name: line(longest.shopName), description: line(longest.shopDescription), province: z.enum(provinces), picture: fromLibrary.nullish() })

/** Holds for an actor who may sell: an active user with the seller's role, in a sandbox that is open and is not the template. */
export const selling = (actor: Actor) => sql`exists (
  select 1 from ${users} join ${sandboxes} on ${sandboxes.id} = ${users.sandboxId}
  where ${users.sandboxId} = ${actor.sandboxId} and ${users.id} = ${actor.userId}
    and ${users.status} = 'active' and ${users.role} = 'seller'
    and not ${sandboxes.isTemplate} and ${sandboxes.expiresAt} > now()
)`

/**
 * Writes a row under an address made here: the folded name, cut short, and five characters of chance.
 * An address the template uses is never taken, so a new row cannot stand in for a seeded page; one the sandbox already holds is tried again.
 */
export async function underANewSlug<Row>(name: string, write: (slug: string) => Promise<Row | undefined>) {
  const base = fold(name).split(' ').filter(Boolean).join('-').slice(0, 48).replace(/-$/, '') || 'moi'
  for (let tries = 0; tries < 5; tries++) {
    const slug = `${base}-${Array.from({ length: 5 }, () => letters[randomInt(letters.length)]).join('')}`
    const written = seededSlugs.has(slug) ? undefined : await write(slug)
    if (written) return written
  }
  throw new Error('no free address after five tries')
}

const mine = (actor: Actor) => and(eq(shops.sandboxId, actor.sandboxId), eq(shops.ownerId, actor.userId))

/** The actor's own shop, whatever its state, with how many products it holds in each state and how many are sold out. An admin has none. */
export async function readShop(actor: Actor | undefined, db: Database = getDb()): Promise<OwnShopAnswer> {
  const none = { counts: {}, soldOut: 0 }
  if (!actor) return { ...none, refused: 'nobody' }
  if (actor.role === 'admin') return { ...none, refused: 'role' }
  const [shop] = await db
    .select({ slug: shops.slug, name: shops.name, description: shops.description, province: shops.province, picture: shops.picture, status: shops.status })
    .from(shops)
    .where(and(mine(actor), shopping(actor)))
  if (!shop) return none
  const held = await db
    .select({ status: products.status, held: count(), soldOut: sql<number>`(count(*) filter (where ${products.stock} = 0))::int` })
    .from(products)
    .innerJoin(shops, and(eq(shops.sandboxId, products.sandboxId), eq(shops.id, products.shopId)))
    .where(mine(actor))
    .groupBy(products.status)
  return { shop, counts: Object.fromEntries(held.map((each) => [each.status, each.held])), soldOut: held.reduce((sum, each) => sum + each.soldOut, 0) }
}

/**
 * A buyer asks to open a shop: it waits for an admin, and its owner stays a buyer until one approves. A buyer whose shop was rejected applies again with the same shop.
 * A sandbox holds a bounded number of shops, counted with the sandbox's row held, so two buyers cannot both take the last place.
 */
export async function openShop(actor: Actor | undefined, typed: unknown, db: Database = getDb()): Promise<ShopAnswer> {
  const asked = profile.safeParse(typed)
  if (!asked.success) return { refused: 'invalid', fields: fieldsOf(asked.error) }
  if (!actor) return { refused: 'nobody' }
  if (actor.role !== 'buyer') return { refused: 'role' }
  if (!(await withinLimit(db, 'seller', actor.sandboxId))) return { refused: 'limit' }
  const { name, description, province, picture = null } = asked.data
  return unlessRefused<ShopAnswer, ShopRefusal>(db, async (tx) => {
    await tx.execute(sql`select 1 from ${sandboxes} where ${sandboxes.id} = ${actor.sandboxId} for no key update`)
    const [buyer] = await tx.select({ id: users.id }).from(users).where(and(eq(users.sandboxId, actor.sandboxId), eq(users.id, actor.userId), eq(users.role, 'buyer'), shopping(actor)))
    if (!buyer) throw new Refusal('nobody')
    const [held] = await tx.select({ id: shops.id, slug: shops.slug, status: shops.status }).from(shops).where(mine(actor))
    if (held) {
      if (!canShopTransition(held.status, 'pending', 'buyer')) throw new Refusal('state')
      await tx.update(shops).set({ name, description, descriptionEn: null, province, picture, status: 'pending' }).where(and(eq(shops.sandboxId, actor.sandboxId), eq(shops.id, held.id)))
      return { shop: held.slug }
    }
    if ((await tx.$count(shops, eq(shops.sandboxId, actor.sandboxId))) >= shopsPerSandbox) throw new Refusal('full')
    const opened = { sandboxId: actor.sandboxId, ownerId: actor.userId, name, description, province, picture, status: 'pending' as const }
    return underANewSlug(name, async (slug) => {
      const [made] = await tx.insert(shops).values({ ...opened, slug }).onConflictDoNothing({ target: [shops.sandboxId, shops.slug] }).returning({ shop: shops.slug })
      return made
    })
  })
}

/** A seller changes the name, the words, the province and the picture of their own shop, and of no other: the shop is found by its owner, never by anything a request names. */
export async function saveShop(actor: Actor | undefined, typed: unknown, db: Database = getDb()): Promise<ShopAnswer> {
  const asked = profile.safeParse(typed)
  if (!asked.success) return { refused: 'invalid', fields: fieldsOf(asked.error) }
  if (!actor) return { refused: 'nobody' }
  if (actor.role !== 'seller') return { refused: 'role' }
  if (!(await withinLimit(db, 'seller', actor.sandboxId))) return { refused: 'limit' }
  const { name, description, province, picture = null } = asked.data
  const descriptionEn = sql`case when ${shops.description} = ${description} then ${shops.descriptionEn} end`
  const [saved] = await db.update(shops).set({ name, description, descriptionEn, province, picture }).where(and(mine(actor), selling(actor))).returning({ shop: shops.slug })
  return saved ?? { refused: 'missing' }
}
