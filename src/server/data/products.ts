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
  const [found] = await tx.select({ id: categories.id }).from(categories).where(and(eq(categories.sandboxId, actor.sandboxId), eq(categories.slug, category)))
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
