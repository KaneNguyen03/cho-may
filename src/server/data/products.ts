import { createHash } from 'node:crypto'
import { and, asc, count, desc, eq, inArray, isNotNull, sql } from 'drizzle-orm'
import type { NodePgQueryResultHKT } from 'drizzle-orm/node-postgres'
import type { PgDatabase } from 'drizzle-orm/pg-core'
import { z } from 'zod'
import { unitPrice } from '../../domain/pricing'
import { canProductTransition, productStatuses, statusAfterEdit, type ProductField, type ProductStatus } from '../../domain/states'
import { fold } from '../../domain/text'
import { getDb } from '../db/client'
import type * as schema from '../db/schema'
import { categories, orderItems, productImages, products, sandboxes, shops, uploads } from '../db/schema'
import { administering, longestDetail, record } from './audit'
import { mostInStock, photosPerProduct, productsPerShop, uploadsPerSandbox, withinLimit } from './limits'
import { Refusal, unlessRefused } from './sandbox'
import { fieldsOf, fromLibrary, library, line, longest, selling, underANewSlug } from './shops'
import type { Actor } from './users'

type Database = PgDatabase<NodePgQueryResultHKT, typeof schema>

export type ProductRefusal = 'invalid' | 'nobody' | 'role' | 'limit' | 'missing' | 'state' | 'full' | 'category' | 'ordered' | 'photos'
export type ProductAnswer = { product?: string; status?: ProductStatus; sentIn?: boolean; hidden?: boolean; deleted?: boolean; refused?: ProductRefusal; fields?: string[] }

export type OwnProduct = { slug: string; title: string; description: string; category: string; priceVnd: number; dealPriceVnd: number | null; stock: number; status: ProductStatus; rejectionReason: string | null; photos: string[] }
export type ProductForm = { categories: { slug: string; nameVi: string; nameEn: string }[]; room: number; uploads: string[]; uploadsLeft: number; product?: OwnProduct; refused?: ProductRefusal }

const slug = z.string().max(120).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
const named = z.object({ product: slug })
const shownOrNot = named.extend({ shown: z.boolean() })
const listedBy = z.object({ status: z.enum(productStatuses).optional() })
const productFields: ProductField[] = ['title', 'description', 'photos', 'category', 'price', 'dealPrice', 'stock']
const holds = (rule: () => unknown) => {
  try {
    return rule() !== undefined
  } catch {
    return false
  }
}
const pricedBySrcDomain = ({ priceVnd, dealPriceVnd }: { priceVnd: number; dealPriceVnd?: number | null }, found: z.RefinementCtx) => {
  if (!holds(() => unitPrice({ priceVnd, quantity: 1 }))) found.addIssue({ code: 'custom', path: ['priceVnd'] })
  else if (!holds(() => unitPrice({ priceVnd, dealPriceVnd, quantity: 1 }))) found.addIssue({ code: 'custom', path: ['dealPriceVnd'] })
}
const fields = z.object({
  title: line(longest.title),
  description: line(longest.description),
  category: slug,
  priceVnd: z.number(),
  dealPriceVnd: z.number().nullish(),
  stock: z.number().int().min(0).max(mostInStock),
  photos: z.array(z.union([fromLibrary, z.uuid()])).min(1).max(photosPerProduct).refine((chosen) => new Set(chosen).size === chosen.length),
})
const made = fields.superRefine(pricedBySrcDomain)
const edited = fields.extend({ product: slug, stockSeen: z.number().int().min(0).max(mostInStock) }).superRefine(pricedBySrcDomain)

const ofItsShop = and(eq(shops.sandboxId, products.sandboxId), eq(shops.id, products.shopId))
const ofTheActor = (actor: Actor) => and(eq(products.sandboxId, actor.sandboxId), eq(shops.ownerId, actor.userId), selling(actor))
const theProduct = (actor: Actor, id: string) => and(eq(products.sandboxId, actor.sandboxId), eq(products.id, id))
const alt = new Map(library.map((each) => [each.photo, each.alt]))
const fromTheLibrary = (path: string) => ({ kind: 'library' as const, path, width: 800, height: 800, alt: alt.get(path) ?? '' })
const photosNamed = (answer: ProductAnswer): ProductAnswer => (answer.refused === 'photos' ? { refused: 'invalid', fields: ['photos'] } : answer)

async function pictures(tx: Database, actor: Actor, productId: string, title: string, photos: string[]) {
  const ids = photos.filter((photo) => !alt.has(photo))
  const stored = and(eq(uploads.sandboxId, actor.sandboxId), eq(uploads.ownerId, actor.userId), isNotNull(uploads.bytes), inArray(uploads.id, ids))
  const mine = ids.length === 0 ? [] : await tx.select({ id: uploads.id, width: uploads.width, height: uploads.height }).from(uploads).where(stored)
  const sizes = new Map(mine.map((each) => [each.id, each]))
  if (!ids.every((id) => sizes.has(id))) throw new Refusal('photos')
  return photos.map((path, position) => {
    const own = sizes.get(path)
    const file = own ? { kind: 'upload' as const, path, width: own.width ?? 0, height: own.height ?? 0, alt: title } : fromTheLibrary(path)
    return { sandboxId: actor.sandboxId, productId, position, ...file }
  })
}

function refusedBeforeAnyRow(actor: Actor | undefined) {
  if (!actor) return 'nobody' as const
  return actor.role === 'seller' ? undefined : ('role' as const)
}

/** Every product of the actor's own shop, newest first, whatever its state, and how many it holds in each state. Another seller's products are never among them. */
export async function readProducts(actor: Actor | undefined, typed: unknown = {}, db: Database = getDb()) {
  const none = { products: [], counts: {} as Partial<Record<ProductStatus, number>> }
  const wanted = listedBy.safeParse(typed)
  if (!wanted.success) return { ...none, refused: 'invalid' as const }
  const refused = refusedBeforeAnyRow(actor)
  if (!actor || refused) return { ...none, refused }
  const { status } = wanted.data
  const [held, shown] = await Promise.all([
    db.select({ status: products.status, held: count() }).from(products).innerJoin(shops, ofItsShop).where(ofTheActor(actor)).groupBy(products.status),
    db
      .select({
        slug: products.slug,
        title: products.title,
        status: products.status,
        rejectionReason: products.rejectionReason,
        priceVnd: products.priceVnd,
        dealPriceVnd: products.dealPriceVnd,
        stock: products.stock,
        soldCount: products.soldCount,
        photo: productImages.path,
        alt: productImages.alt,
      })
      .from(products)
      .innerJoin(shops, ofItsShop)
      .leftJoin(productImages, and(eq(productImages.sandboxId, products.sandboxId), eq(productImages.productId, products.id), eq(productImages.position, 0)))
      .where(and(ofTheActor(actor), status ? eq(products.status, status) : undefined))
      .orderBy(desc(products.createdAt), asc(products.id)),
  ])
  return { products: shown, counts: Object.fromEntries(held.map((each) => [each.status, each.held])) as Partial<Record<ProductStatus, number>> }
}

/**
 * What the product form needs: the categories of the actor's sandbox, how many more products their shop may hold, the photographs the actor uploaded,
 * how many more the sandbox may hold, and, given a product of their own shop, that product. Another seller's product and another seller's photographs are missing.
 */
export async function readProduct(actor: Actor | undefined, typed: unknown = {}, db: Database = getDb()): Promise<ProductForm> {
  const none = { categories: [], room: 0, uploads: [], uploadsLeft: 0 }
  const wanted = named.partial().safeParse(typed)
  if (!wanted.success) return { ...none, refused: 'invalid' }
  const refused = refusedBeforeAnyRow(actor)
  if (!actor || refused) return { ...none, refused }
  const [inCategory, [shop], held] = await Promise.all([
    db.select({ slug: categories.slug, nameVi: categories.nameVi, nameEn: categories.nameEn }).from(categories).where(and(eq(categories.sandboxId, actor.sandboxId), selling(actor))).orderBy(asc(categories.position)),
    db.select({ held: count(products.id) }).from(shops).leftJoin(products, ofItsShop).where(and(eq(shops.sandboxId, actor.sandboxId), eq(shops.ownerId, actor.userId), selling(actor))).groupBy(shops.id),
    db.select({ id: uploads.id, ownerId: uploads.ownerId, bytes: uploads.bytes }).from(uploads).where(eq(uploads.sandboxId, actor.sandboxId)).orderBy(asc(uploads.place)),
  ])
  if (!shop) return { ...none, refused: 'missing' }
  const own = held.filter((each) => each.ownerId === actor.userId && each.bytes !== null).map((each) => each.id)
  const form = { categories: inCategory, room: Math.max(0, productsPerShop - shop.held), uploads: own, uploadsLeft: Math.max(0, uploadsPerSandbox - held.length) }
  if (!wanted.data.product) return form
  const [found] = await db
    .select({
      id: products.id,
      slug: products.slug,
      title: products.title,
      description: products.description,
      category: categories.slug,
      priceVnd: products.priceVnd,
      dealPriceVnd: products.dealPriceVnd,
      stock: products.stock,
      status: products.status,
      rejectionReason: products.rejectionReason,
    })
    .from(products)
    .innerJoin(shops, ofItsShop)
    .innerJoin(categories, and(eq(categories.sandboxId, products.sandboxId), eq(categories.id, products.categoryId)))
    .where(and(ofTheActor(actor), eq(products.slug, wanted.data.product)))
  if (!found) return { ...none, refused: 'missing' }
  const { id, ...product } = found
  const chosen = await db.select({ photo: productImages.path }).from(productImages).where(and(eq(productImages.sandboxId, actor.sandboxId), eq(productImages.productId, id))).orderBy(asc(productImages.position))
  return { ...form, product: { ...product, photos: chosen.map((each) => each.photo) } }
}

async function lockedProduct(tx: Database, actor: Actor, product: string, strength: 'no key update' | 'update' = 'no key update') {
  await tx.execute(sql`select 1 from ${sandboxes} where ${sandboxes.id} = ${actor.sandboxId} for key share`)
  const [found] = await tx
    .select({
      id: products.id,
      status: products.status,
      title: products.title,
      titleEn: products.titleEn,
      description: products.description,
      category: categories.slug,
      priceVnd: products.priceVnd,
      dealPriceVnd: products.dealPriceVnd,
      stock: products.stock,
    })
    .from(products)
    .innerJoin(shops, ofItsShop)
    .innerJoin(categories, and(eq(categories.sandboxId, products.sandboxId), eq(categories.id, products.categoryId)))
    .where(and(ofTheActor(actor), eq(products.slug, product)))
    .for(strength, { of: products })
  if (!found) throw new Refusal('missing')
  return found
}

async function categoryOf(tx: Database, actor: Actor, category: string) {
  const [found] = await tx.select({ id: categories.id }).from(categories).where(and(eq(categories.sandboxId, actor.sandboxId), eq(categories.slug, category))).for('key share')
  if (!found) throw new Refusal('category')
  return found.id
}

/**
 * A seller adds a product to their own shop. It waits for an admin: nothing a seller creates is on sale before one has seen it.
 * The title is folded for search by the function every title goes through, the photographs are names from the licensed library or photographs the seller uploaded, and the address is made here.
 * A shop holds a bounded number of products, counted with the shop's row held.
 */
export async function createProduct(actor: Actor | undefined, typed: unknown, db: Database = getDb()): Promise<ProductAnswer> {
  const asked = made.safeParse(typed)
  if (!asked.success) return { refused: 'invalid', fields: fieldsOf(asked.error) }
  const refused = refusedBeforeAnyRow(actor)
  if (!actor || refused) return { refused }
  if (!(await withinLimit(db, 'seller', actor.sandboxId))) return { refused: 'limit' }
  const { title, description, category, priceVnd, dealPriceVnd = null, stock, photos } = asked.data
  if (!canProductTransition('draft', 'pending', 'seller')) return { refused: 'state' }
  const answer = await unlessRefused<ProductAnswer, ProductRefusal>(db, async (tx) => {
    await tx.execute(sql`select 1 from ${sandboxes} where ${sandboxes.id} = ${actor.sandboxId} for key share`)
    const [shop] = await tx.select({ id: shops.id }).from(shops).where(and(eq(shops.sandboxId, actor.sandboxId), eq(shops.ownerId, actor.userId), selling(actor))).for('no key update')
    if (!shop) throw new Refusal('missing')
    const categoryId = await categoryOf(tx, actor, category)
    if ((await tx.$count(products, and(eq(products.sandboxId, actor.sandboxId), eq(products.shopId, shop.id)))) >= productsPerShop) throw new Refusal('full')
    const row = { sandboxId: actor.sandboxId, shopId: shop.id, categoryId, title, titleFolded: fold(title), description, priceVnd, dealPriceVnd, stock, status: 'pending' as const }
    const added = await underANewSlug(title, async (slug) => {
      const [written] = await tx.insert(products).values({ ...row, slug }).onConflictDoNothing({ target: [products.sandboxId, products.slug] }).returning({ id: products.id, slug: products.slug })
      return written
    })
    await tx.insert(productImages).values(await pictures(tx, actor, added.id, title, photos))
    return { product: added.slug, status: 'pending' }
  })
  return photosNamed(answer)
}

/**
 * A seller changes a product of their own shop. What the change does to its state is src/domain's to say: a new price, deal price or stock applies at once,
 * and any other change sends a product that is on sale, hidden or rejected to an admin again.
 * Stock moves by the difference between what the form showed and what was typed, applied to the locked row and never below zero: units ordered or returned meanwhile are not lost.
 * Rows are locked in the order every transaction takes them, the sandbox, shared, then the product, as a checkout locks it: a change of stock and an order of the same product wait for each other.
 * Words a seller changes are shown as typed in both languages, so the seeded translation of a changed title or description is dropped.
 */
export async function saveProduct(actor: Actor | undefined, typed: unknown, db: Database = getDb()): Promise<ProductAnswer> {
  const asked = edited.safeParse(typed)
  if (!asked.success) return { refused: 'invalid', fields: fieldsOf(asked.error) }
  const refused = refusedBeforeAnyRow(actor)
  if (!actor || refused) return { refused }
  if (!(await withinLimit(db, 'seller', actor.sandboxId))) return { refused: 'limit' }
  const { product, title, description, category, priceVnd, dealPriceVnd = null, photos, stock, stockSeen } = asked.data
  const answer = await unlessRefused<ProductAnswer, ProductRefusal>(db, async (tx) => {
    const before = await lockedProduct(tx, actor, product)
    const shown = await tx.select({ photo: productImages.path }).from(productImages).where(and(eq(productImages.sandboxId, actor.sandboxId), eq(productImages.productId, before.id))).orderBy(asc(productImages.position))
    const changes: Record<ProductField, boolean> = {
      title: title !== before.title,
      description: description !== before.description,
      category: category !== before.category,
      photos: photos.join() !== shown.map((each) => each.photo).join(),
      price: priceVnd !== before.priceVnd,
      dealPrice: dealPriceVnd !== before.dealPriceVnd,
      stock: stock !== stockSeen,
    }
    const status = statusAfterEdit(before.status, productFields.filter((field) => changes[field]))
    if (status !== before.status && !canProductTransition(before.status, status, 'seller')) throw new Refusal('state')
    const titleEn = changes.title ? null : before.titleEn
    const written = {
      title,
      titleEn,
      titleFolded: fold(`${title} ${titleEn ?? ''}`),
      description,
      categoryId: changes.category ? await categoryOf(tx, actor, category) : undefined,
      priceVnd,
      dealPriceVnd,
      stock: Math.min(mostInStock, Math.max(0, before.stock + stock - stockSeen)),
      status,
      ...(changes.description && { descriptionEn: null }),
      ...(status !== before.status && { rejectionReason: null }),
    }
    await tx.update(products).set(written).where(theProduct(actor, before.id))
    if (changes.photos || changes.title) {
      await tx.delete(productImages).where(and(eq(productImages.sandboxId, actor.sandboxId), eq(productImages.productId, before.id)))
      await tx.insert(productImages).values(await pictures(tx, actor, before.id, title, photos))
    }
    return { product, status, sentIn: status !== before.status }
  })
  return photosNamed(answer)
}

/** A seller takes a product of their own shop off sale, or puts a hidden one back: the two moves src/domain gives a seller. A product that waits for an admin, or was rejected, cannot be put on sale this way. */
export async function showOrHide(actor: Actor | undefined, typed: unknown, db: Database = getDb()): Promise<ProductAnswer> {
  const asked = shownOrNot.safeParse(typed)
  if (!asked.success) return { refused: 'invalid' }
  const refused = refusedBeforeAnyRow(actor)
  if (!actor || refused) return { refused }
  if (!(await withinLimit(db, 'seller', actor.sandboxId))) return { refused: 'limit' }
  const { product, shown } = asked.data
  return unlessRefused<ProductAnswer, ProductRefusal>(db, async (tx) => {
    const before = await lockedProduct(tx, actor, product)
    const status = shown ? 'active' : 'hidden'
    if (before.status !== status && !canProductTransition(before.status, status, 'seller')) throw new Refusal('state')
    await tx.update(products).set({ status }).where(theProduct(actor, before.id))
    return { product, status }
  })
}

/**
 * A seller removes a product of their own shop. A product that was ever ordered is not removed, because the orders point at it: one on sale is hidden instead,
 * a hidden one stays hidden, and one that waits or was rejected is refused. Its row is locked as a checkout locks it, so an order placed at the same moment is seen.
 */
export async function deleteProduct(actor: Actor | undefined, typed: unknown, db: Database = getDb()): Promise<ProductAnswer> {
  const asked = named.safeParse(typed)
  if (!asked.success) return { refused: 'invalid' }
  const refused = refusedBeforeAnyRow(actor)
  if (!actor || refused) return { refused }
  if (!(await withinLimit(db, 'seller', actor.sandboxId))) return { refused: 'limit' }
  const { product } = asked.data
  return unlessRefused<ProductAnswer, ProductRefusal>(db, async (tx) => {
    const before = await lockedProduct(tx, actor, product, 'update')
    const ordered = await tx.$count(orderItems, and(eq(orderItems.sandboxId, actor.sandboxId), eq(orderItems.productId, before.id)))
    if (ordered === 0) {
      await tx.delete(products).where(theProduct(actor, before.id))
      return { product, deleted: true }
    }
    if (before.status !== 'hidden' && !canProductTransition(before.status, 'hidden', 'seller')) throw new Refusal('ordered')
    await tx.update(products).set({ status: 'hidden' }).where(theProduct(actor, before.id))
    return { product, status: 'hidden', hidden: true }
  })
}

export const queueToAPage = 10
export type ModerationRefusal = 'invalid' | 'missing' | 'limit' | 'state' | 'changed' | 'spent'
export type ModerationAnswer = { product?: string; status?: ProductStatus; refused?: ModerationRefusal; fields?: string[] }

const queued = z.object({ status: z.enum(productStatuses).optional(), page: z.number().int().min(1).max(1_000).optional() })
const seen = z.string().max(64)
const verdict = z.discriminatedUnion('to', [
  z.object({ product: slug, seen, to: z.literal('active') }),
  z.object({ product: slug, seen, to: z.literal('rejected'), reason: line(longestDetail) }),
])

type Reviewed = { title: string; description: string; category: string; priceVnd: number; dealPriceVnd: number | null; photos: string[] }

/**
 * The mark of a product as a review page showed it: what an admin judges, which is its words, its category, its prices and its photographs. A form hands it back, and it is only ever compared,
 * so a verdict is given on what was read and never on what a seller wrote in the meantime. Stock is no part of it: orders move it all day.
 */
export const reviewedAs = ({ title, description, category, priceVnd, dealPriceVnd, photos }: Reviewed) =>
  createHash('sha256').update(JSON.stringify([title, description, category, priceVnd, dealPriceVnd, photos])).digest('base64url')

const inReview = (db: Database, actor: Actor, product: string) =>
  db
    .select({
      id: products.id,
      slug: products.slug,
      title: products.title,
      description: products.description,
      status: products.status,
      rejectionReason: products.rejectionReason,
      priceVnd: products.priceVnd,
      dealPriceVnd: products.dealPriceVnd,
      stock: products.stock,
      category: categories.slug,
      categoryVi: categories.nameVi,
      categoryEn: categories.nameEn,
      shop: shops.slug,
      shopName: shops.name,
      shopStatus: shops.status,
    })
    .from(products)
    .innerJoin(shops, ofItsShop)
    .innerJoin(categories, and(eq(categories.sandboxId, products.sandboxId), eq(categories.id, products.categoryId)))
    .where(and(eq(products.sandboxId, actor.sandboxId), eq(products.slug, product), administering(actor)))

const photosOf = (db: Database, sandboxId: string, id: string) =>
  db.select({ photo: productImages.path, alt: productImages.alt }).from(productImages).where(and(eq(productImages.sandboxId, sandboxId), eq(productImages.productId, id))).orderBy(asc(productImages.position))

/**
 * A page of the products of the actor's own sandbox in one state, ten to a page, and how many it holds in each state: those that wait for a verdict by default, the longest wait first; any other state newest first.
 * A page past the last is the last. Anyone who is not an admin of that sandbox is answered "missing".
 */
export async function readQueue(actor: Actor | undefined, typed: unknown = {}, db: Database = getDb()) {
  const wanted = queued.safeParse(typed)
  if (actor?.role !== 'admin' || !wanted.success) return { products: [], counts: {} as Partial<Record<ProductStatus, number>>, status: 'pending' as ProductStatus, page: 1, pages: 1, refused: 'missing' as const }
  const { status = 'pending', page = 1 } = wanted.data
  const mine = and(eq(products.sandboxId, actor.sandboxId), administering(actor))
  const held = await db.select({ status: products.status, held: count() }).from(products).where(mine).groupBy(products.status)
  const counts: Partial<Record<ProductStatus, number>> = Object.fromEntries(held.map((each) => [each.status, each.held]))
  const pages = Math.max(1, Math.ceil((counts[status] ?? 0) / queueToAPage))
  const at = Math.min(page, pages)
  const shown = await db
    .select({ slug: products.slug, title: products.title, status: products.status, rejectionReason: products.rejectionReason, priceVnd: products.priceVnd, dealPriceVnd: products.dealPriceVnd, shopName: shops.name, photo: productImages.path, alt: productImages.alt })
    .from(products)
    .innerJoin(shops, ofItsShop)
    .leftJoin(productImages, and(eq(productImages.sandboxId, products.sandboxId), eq(productImages.productId, products.id), eq(productImages.position, 0)))
    .where(and(mine, eq(products.status, status)))
    .orderBy(status === 'pending' ? asc(products.createdAt) : desc(products.createdAt), asc(products.id))
    .limit(queueToAPage)
    .offset((at - 1) * queueToAPage)
  return { products: shown, counts, status, page: at, pages }
}

/**
 * One product of the actor's own sandbox as an admin judges it: its words, prices, category, shop and every photograph, the verdicts src/domain allows from where it stands, and the mark of what is shown.
 * A product of another sandbox, one that does not exist and one asked for by anyone who is not an admin of that sandbox are all missing.
 */
export async function readForReview(actor: Actor | undefined, typed: unknown, db: Database = getDb()) {
  const wanted = named.safeParse(typed)
  if (actor?.role !== 'admin' || !wanted.success) return { refused: 'missing' as const }
  const [found] = await inReview(db, actor, wanted.data.product)
  if (!found) return { refused: 'missing' as const }
  const { id, ...product } = found
  const photos = await photosOf(db, actor.sandboxId, id)
  const moves = (['active', 'rejected'] as const).filter((to) => canProductTransition(product.status, to, 'admin'))
  return { product: { ...product, photos, moves, seen: reviewedAs({ ...product, photos: photos.map((each) => each.photo) }) } }
}

/**
 * The one way an admin moves a product of their own sandbox: approve one that waits, reject it with a reason, or take one that is on sale down with a reason. Whether a move may be made from where the product stands
 * is src/domain's to say, and nothing else decides it. One transaction: the sandbox, shared, then the product's row, as its seller's own change and a checkout lock it, so of a verdict and a seller's edit one waits for the other;
 * then the verdict is compared with the mark of the page it was given on, and a product that was changed since is refused as "changed". The line of the audit log is written in the same transaction.
 * A rejected product keeps the reason for its seller. To anyone who is not an admin of that sandbox every product is "missing".
 */
export async function moveProduct(actor: Actor | undefined, typed: unknown, db: Database = getDb()): Promise<ModerationAnswer> {
  if (actor?.role !== 'admin') return { refused: 'missing' }
  const asked = verdict.safeParse(typed)
  if (!asked.success) return { refused: 'invalid', fields: fieldsOf(asked.error) }
  if (!(await withinLimit(db, 'admin', actor.sandboxId))) return { refused: 'limit' }
  const { product, to } = asked.data
  const reason = asked.data.to === 'rejected' ? asked.data.reason : null
  return unlessRefused<ModerationAnswer, ModerationRefusal>(db, async (tx) => {
    await tx.execute(sql`select 1 from ${sandboxes} where ${sandboxes.id} = ${actor.sandboxId} for key share`)
    const [found] = await inReview(tx, actor, product).for('no key update', { of: products })
    if (!found) throw new Refusal('missing')
    if (!canProductTransition(found.status, to, 'admin')) throw new Refusal('state')
    const photos = await photosOf(tx, actor.sandboxId, found.id)
    if (reviewedAs({ ...found, photos: photos.map((each) => each.photo) }) !== asked.data.seen) throw new Refusal('changed')
    const action = to === 'active' ? 'product_approved' : found.status === 'active' ? 'product_taken_down' : 'product_rejected'
    await record(tx, actor, { action, targetType: 'product', targetId: found.id, detail: reason })
    await tx.update(products).set({ status: to, rejectionReason: reason }).where(theProduct(actor, found.id))
    return { product, status: to }
  })
}
