import { expect, test } from 'vitest'
import { productStatus, shopStatus, userRole } from '../server/db/schema'
import {
  canProductTransition,
  canShopTransition,
  canTransition,
  orderStatuses,
  paymentMethods,
  paymentStatus,
  productStatuses,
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
  'active → hidden': 'seller',
  'hidden → active': 'seller',
  'active → pending': 'seller',
}

const shopTable: Table = {
  'pending → active': 'admin',
  'pending → rejected': 'admin',
  'active → suspended': 'admin',
  'suspended → active': 'admin',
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
  expect(everyPair(productStatuses, productTable).filter((pair) => pair.allowed)).toHaveLength(6)
  expect(everyPair(shopStatuses, shopTable).filter((pair) => pair.allowed)).toHaveLength(4)
  expect(orderPairs.filter((pair) => pair.allowed && (pair.from === 'delivered' || pair.from === 'cancelled' || pair.from === pair.to))).toEqual([])
  expect(orderPairs.filter((pair) => pair.allowed && pair.role === 'buyer').map((pair) => `${pair.from} → ${pair.to}`)).toEqual(['pending → cancelled', 'confirmed → cancelled'])
})

test('the report: the full order-state table', () => {
  const cell = (from: string, to: string) => roles.filter((role) => canTransition(from as never, to as never, role)).join(', ') || '—'
  const rows = orderStatuses.map((from) => [from, ...orderStatuses.map((to) => cell(from, to))].map((text) => text.padEnd(22)).join(''))
  console.log(['order states: who may move an order from the row to the column', ['from \\ to', ...orderStatuses].map((text) => text.padEnd(22)).join(''), ...rows].join('\n'))
  expect(rows).toHaveLength(orderStatuses.length)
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
})

test('an active product goes back to pending when its title, description or photos change, and for nothing else', () => {
  for (const field of ['title', 'description', 'photos']) expect(statusAfterEdit('active', [field])).toBe('pending')
  expect(statusAfterEdit('active', ['price', 'stock', 'dealPrice', 'category'])).toBe('active')
  expect(statusAfterEdit('active', ['stock', 'title'])).toBe('pending')
  expect(statusAfterEdit('active', [])).toBe('active')
  for (const status of productStatuses.filter((status) => status !== 'active')) expect(statusAfterEdit(status, ['title', 'photos'])).toBe(status)
})

test('a wallet order is paid at checkout and refunded when cancelled; a cash order is unpaid until delivered', () => {
  const paid = Object.fromEntries(paymentMethods.map((method) => [method, orderStatuses.map((status) => paymentStatus(method, status))]))
  expect(paid).toEqual({
    wallet: ['paid', 'paid', 'paid', 'paid', 'refunded'],
    cod: ['unpaid', 'unpaid', 'unpaid', 'paid', 'unpaid'],
  })
  expect(() => paymentStatus('card' as never, 'delivered')).toThrow(RangeError)
})
