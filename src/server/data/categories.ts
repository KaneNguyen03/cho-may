import { and, asc, eq, sql } from 'drizzle-orm'
import type { NodePgQueryResultHKT } from 'drizzle-orm/node-postgres'
import type { PgDatabase } from 'drizzle-orm/pg-core'
import { z } from 'zod'
import { getDb } from '../db/client'
import type * as schema from '../db/schema'
import { categories, products, sandboxes } from '../db/schema'
import { administering, record } from './audit'
import { categoriesPerSandbox, withinLimit } from './limits'
import { Refusal, unlessRefused } from './sandbox'
import { fieldsOf, line, underANewSlug } from './shops'
import type { Actor } from './users'

type Database = PgDatabase<NodePgQueryResultHKT, typeof schema>

export const longestCategoryName = 40
export type CategoryRefusal = 'invalid' | 'missing' | 'limit' | 'full' | 'products' | 'edge' | 'spent'
export type CategoryAnswer = { category?: string; refused?: CategoryRefusal; fields?: string[] }

const address = z.string().max(120).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
const name = line(longestCategoryName)
const changes = z.discriminatedUnion('do', [
  z.object({ do: z.literal('create'), name }),
  z.object({ do: z.literal('rename'), category: address, name }),
  z.object({ do: z.enum(['up', 'down', 'delete']), category: address }),
])

/**
 * Every category of the actor's own sandbox in the order the market shows them, each with how many products point at it, whatever their state.
 * Anyone who is not an admin of that sandbox is answered "missing".
 */
export async function readCategories(actor: Actor | undefined, db: Database = getDb()) {
  if (actor?.role !== 'admin') return { categories: [], room: 0, refused: 'missing' as const }
  const held = await db
    .select({ slug: categories.slug, nameVi: categories.nameVi, nameEn: categories.nameEn, products: sql<number>`(select count(*)::int from ${products} held where held.sandbox_id = ${categories}.sandbox_id and held.category_id = ${categories}.id)` })
    .from(categories)
    .where(and(eq(categories.sandboxId, actor.sandboxId), administering(actor)))
    .orderBy(asc(categories.position), asc(categories.id))
  return { categories: held, room: Math.max(0, categoriesPerSandbox - held.length) }
}

/**
 * The one way an admin changes the categories of their own sandbox: create one, rename one, move one a place up or down, or delete one that no product points at.
 * A name is one tidy line of plain text, shown as typed in both languages. An address is made here from the name, is never one the template uses, and stays when the name changes.
 * One transaction: the sandbox, shared, then every category of the sandbox in the order of their ids, so two admins who reorder at the same moment act one after the other;
 * a product that is being put into a category holds that category's row, so a delete waits for it and then finds the product. The line of the audit log is written in the same transaction.
 * A deleted category is named in its line, because nothing else keeps its name. To anyone who is not an admin of that sandbox every category is "missing".
 */
export async function changeCategory(actor: Actor | undefined, typed: unknown, db: Database = getDb()): Promise<CategoryAnswer> {
  if (actor?.role !== 'admin') return { refused: 'missing' }
  const asked = changes.safeParse(typed)
  if (!asked.success) return { refused: 'invalid', fields: fieldsOf(asked.error) }
  if (!(await withinLimit(db, 'admin', actor.sandboxId))) return { refused: 'limit' }
  const wanted = asked.data
  const mine = eq(categories.sandboxId, actor.sandboxId)
  return unlessRefused<CategoryAnswer, CategoryRefusal>(db, async (tx) => {
    await tx.execute(sql`select 1 from ${sandboxes} where ${sandboxes.id} = ${actor.sandboxId} for key share`)
    await tx.select({ id: categories.id }).from(categories).where(and(mine, administering(actor))).orderBy(asc(categories.id)).for('no key update')
    const held = await tx.select({ id: categories.id, slug: categories.slug, name: categories.nameVi, position: categories.position }).from(categories).where(and(mine, administering(actor))).orderBy(asc(categories.position), asc(categories.id))
    if (wanted.do === 'create') {
      if (held.length >= categoriesPerSandbox) throw new Refusal('full')
      const row = { sandboxId: actor.sandboxId, nameVi: wanted.name, nameEn: wanted.name, position: (held.at(-1)?.position ?? -1) + 1 }
      const made = await underANewSlug(wanted.name, async (slug) => {
        const [written] = await tx.insert(categories).values({ ...row, slug }).onConflictDoNothing({ target: [categories.sandboxId, categories.slug] }).returning({ id: categories.id, slug: categories.slug })
        return written
      })
      await record(tx, actor, { action: 'category_created', targetType: 'category', targetId: made.id })
      return { category: made.slug }
    }
    const at = held.findIndex((each) => each.slug === wanted.category)
    const found = held[at]
    if (!found) throw new Refusal('missing')
    const theCategory = and(mine, eq(categories.id, found.id))
    if (wanted.do === 'rename') {
      await record(tx, actor, { action: 'category_renamed', targetType: 'category', targetId: found.id })
      await tx.update(categories).set({ nameVi: wanted.name, nameEn: wanted.name }).where(theCategory)
    } else if (wanted.do === 'delete') {
      await tx.select({ id: categories.id }).from(categories).where(theCategory).for('update')
      if ((await tx.$count(products, and(eq(products.sandboxId, actor.sandboxId), eq(products.categoryId, found.id)))) > 0) throw new Refusal('products')
      await record(tx, actor, { action: 'category_deleted', targetType: 'category', targetId: found.id, detail: found.name })
      await tx.delete(categories).where(theCategory)
    } else {
      const beside = held[wanted.do === 'up' ? at - 1 : at + 1]
      if (!beside) throw new Refusal('edge')
      await record(tx, actor, { action: 'category_moved', targetType: 'category', targetId: found.id })
      const inOrder = held.map((each) => (each === found ? beside : each === beside ? found : each))
      for (const [position, each] of inOrder.entries()) if (each.position !== position) await tx.update(categories).set({ position }).where(and(mine, eq(categories.id, each.id)))
    }
    return { category: found.slug }
  })
}
