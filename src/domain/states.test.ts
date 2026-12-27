import { expect, test } from 'vitest'
import { productStatus, reviewStatus, shopStatus, userRole } from '../server/db/schema'
import {
  canProductTransition,
  canReviewTransition,
  canShopTransition,
  canTransition,
  orderStatuses,
  paymentMethods,
  paymentStatus,
  productStatuses,
  reviewStatuses,
  roles,
  shopStatuses,
  statusAfterEdit,
} from './states'

type Table = Record<string, string>

const orderTable: Table = {
  'pending → confirmed': 'seller',
  'confirmed → shipping': 'seller',
  'shipping → delivered': 'seller',
  'pending → cancelled': 'buyer seller admin',
  'confirmed → cancelled': 'buyer seller admin',
  'shipping → cancelled': 'admin',
}

const productTable: Table = {
  'draft → pending': 'seller',
  'pending → active': 'admin',
  'pending → rejected': 'admin',
  'active → rejected': 'admin',
  'active → hidden': 'seller',
  'hidden → active': 'seller',
  'active → pending': 'seller',
  'hidden → pending': 'seller',
  'rejected → pending': 'seller',
}

const shopTable: Table = {
  'pending → active': 'admin',
  'pending → rejected': 'admin',
  'active → suspended': 'admin',
  'suspended → active': 'admin',
  'rejected → pending': 'buyer',
}

const everyPair = <Status extends string>(statuses: readonly Status[], table: Table) =>
  statuses.flatMap((from) =>
    statuses.flatMap((to) =>
      roles.map((role) => ({ from, to, role, allowed: (table[`${from} → ${to}`] ?? '').split(' ').includes(role) })),
    ),
  )
const verdict = ({ allowed }: { allowed: boolean }) => (allowed ? 'allowed' : 'refused')
const named = <Pair extends { allowed: boolean }>(pairs: Pair[]) => pairs.map((pair) => ({ ...pair, verdict: verdict(pair) }))

const orderPairs = everyPair(orderStatuses, orderTable)

test.each(named(orderPairs))('order: $from → $to by the $role is $verdict', ({ from, to, role, allowed }) => {
  expect(canTransition(from, to, role)).toBe(allowed)
})

test.each(named(everyPair(productStatuses, productTable)))('product: $from → $to by the $role is $verdict', ({ from, to, role, allowed }) => {
  expect(canProductTransition(from, to, role)).toBe(allowed)
})

test.each(named(everyPair(shopStatuses, shopTable)))('shop: $from → $to by the $role is $verdict', ({ from, to, role, allowed }) => {
  expect(canShopTransition(from, to, role)).toBe(allowed)
})

test('the tables cover every pair for every role, and allow only what the design names', () => {
  expect(orderPairs).toHaveLength(5 * 5 * 3)
  expect(orderPairs.filter((pair) => pair.allowed)).toHaveLength(10)
  expect(everyPair(productStatuses, productTable).filter((pair) => pair.allowed)).toHaveLength(9)
  expect(everyPair(shopStatuses, shopTable).filter((pair) => pair.allowed)).toHaveLength(5)
  expect(orderPairs.filter((pair) => pair.allowed && (pair.from === 'delivered' || pair.from === 'cancelled' || pair.from === pair.to))).toEqual([])
  expect(orderPairs.filter((pair) => pair.allowed && pair.role === 'buyer').map((pair) => `${pair.from} → ${pair.to}`)).toEqual(['pending → cancelled', 'confirmed → cancelled'])
})

test('the report: the full order-state table', () => {
  const cell = (from: string, to: string) => roles.filter((role) => canTransition(from as never, to as never, role)).join(', ') || '—'
  const rows = orderStatuses.map((from) => [from, ...orderStatuses.map((to) => cell(from, to))].map((text) => text.padEnd(22)).join(''))
  console.log(['order states: who may move an order from the row to the column', ['from \\ to', ...orderStatuses].map((text) => text.padEnd(22)).join(''), ...rows].join('\n'))
  expect(rows).toHaveLength(orderStatuses.length)
})

test('a product an admin took down is rejected: its seller cannot show it again, only send in an edit of what was reviewed, and only an admin puts it back on sale', () => {
  expect(canProductTransition('active', 'rejected', 'admin')).toBe(true)
  for (const role of ['seller', 'buyer'] as const) expect(canProductTransition('active', 'rejected', role), role).toBe(false)
  for (const from of ['hidden', 'draft', 'rejected'] as const) expect(canProductTransition(from, 'rejected', 'admin'), from).toBe(false)
  for (const to of ['active', 'hidden'] as const) expect(canProductTransition('rejected', to, 'seller'), to).toBe(false)
  expect(statusAfterEdit('rejected', ['price', 'stock'])).toBe('rejected')
  expect(statusAfterEdit('rejected', ['description'])).toBe('pending')
  expect(canProductTransition('pending', 'active', 'admin')).toBe(true)
})

test.each(named(everyPair(reviewStatuses, { 'visible → hidden': 'admin' })))('rating: $from → $to by the $role is $verdict', ({ from, to, role, allowed }) => {
  expect(canReviewTransition(from, to, role)).toBe(allowed)
})

test('a state or a role that is not in the table is refused, whatever it is called', () => {
  const unknown = (word: string) => word as never
  expect(canTransition('pending', unknown('refunded'), 'admin')).toBe(false)
  expect(canTransition(unknown('new'), 'confirmed', 'seller')).toBe(false)
  expect(canTransition('pending', 'confirmed', unknown('owner'))).toBe(false)
  expect(canTransition('pending', 'confirmed', unknown('SELLER'))).toBe(false)
  expect(canTransition('pending', 'confirmed', unknown(''))).toBe(false)
  expect(canTransition(unknown('constructor'), unknown('toString'), unknown('length'))).toBe(false)
  expect(canTransition(undefined as never, undefined as never, undefined as never)).toBe(false)
  expect(canProductTransition('active', unknown('deleted'), 'admin')).toBe(false)
  expect(canShopTransition('active', unknown('closed'), 'admin')).toBe(false)
})

test('the roles and the product and shop states are the database\'s own', () => {
  expect(roles).toEqual(userRole.enumValues)
  expect(productStatuses).toEqual(productStatus.enumValues)
  expect(shopStatuses).toEqual(shopStatus.enumValues)
  expect(reviewStatuses).toEqual(reviewStatus.enumValues)
})

test('only a change of price or stock applies at once: any other change sends a product on sale or hidden back to pending', () => {
  for (const status of ['active', 'hidden'] as const) {
    for (const field of ['title', 'description', 'photos', 'category'] as const) expect(statusAfterEdit(status, [field]), `${status}, ${field}`).toBe('pending')
    expect(statusAfterEdit(status, ['price', 'dealPrice', 'stock'])).toBe(status)
    expect(statusAfterEdit(status, ['stock', 'title'])).toBe('pending')
    expect(statusAfterEdit(status, [])).toBe(status)
  }
})

test('a seller cannot hide a product, change what it shows and put it back on sale unreviewed', () => {
  expect(canProductTransition('active', 'hidden', 'seller')).toBe(true)
  const afterTheEdit = statusAfterEdit('hidden', ['photos'])
  expect(afterTheEdit).toBe('pending')
  expect(canProductTransition(afterTheEdit, 'active', 'seller')).toBe(false)
  expect(canProductTransition(afterTheEdit, 'active', 'admin')).toBe(true)
})

test('a field name the rule does not know is reviewed, never let through', () => {
  for (const field of ['images', 'Title', 'price ', '', 'constructor']) expect(statusAfterEdit('active', [field as never]), field).toBe('pending')
})

test('an edit moves no product that is a draft or already waiting, and every move it makes is in the table', () => {
  for (const status of ['draft', 'pending'] as const) expect(statusAfterEdit(status, ['title', 'photos'])).toBe(status)
  const moved = productStatuses.filter((status) => statusAfterEdit(status, ['title']) !== status)
  expect(moved).toEqual(['active', 'rejected', 'hidden'])
  for (const status of moved) expect(canProductTransition(status, statusAfterEdit(status, ['title']), 'seller')).toBe(true)
})

test('a rejected product is sent in again by changing what was reviewed, never by a new price or stock alone, and only an admin puts it on sale', () => {
  for (const field of ['title', 'description', 'photos', 'category'] as const) expect(statusAfterEdit('rejected', [field]), field).toBe('pending')
  expect(statusAfterEdit('rejected', ['price', 'dealPrice', 'stock'])).toBe('rejected')
  expect(statusAfterEdit('rejected', [])).toBe('rejected')
  for (const to of ['active', 'hidden'] as const) expect(canProductTransition('rejected', to, 'seller'), to).toBe(false)
})

test('a rejected shop applies again at the hand of the buyer who owns it, and nobody but an admin opens a shop', () => {
  expect(canShopTransition('rejected', 'pending', 'buyer')).toBe(true)
  for (const role of roles) expect(canShopTransition('rejected', 'active', role), role).toBe(false)
  for (const role of ['buyer', 'seller'] as const) for (const from of shopStatuses) expect(canShopTransition(from, 'active', role), `${from} by the ${role}`).toBe(false)
})

test('a wallet order is paid at checkout and refunded when cancelled; a cash order is unpaid until delivered', () => {
  const paid = Object.fromEntries(paymentMethods.map((method) => [method, orderStatuses.map((status) => paymentStatus(method, status))]))
  expect(paid).toEqual({
    wallet: ['paid', 'paid', 'paid', 'paid', 'refunded'],
    cod: ['unpaid', 'unpaid', 'unpaid', 'paid', 'unpaid'],
  })
  expect(() => paymentStatus('card' as never, 'delivered')).toThrow(RangeError)
})
