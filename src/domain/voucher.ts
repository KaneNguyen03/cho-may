import { dong, mostVnd, portion } from './money'

export type Voucher = {
  kind: 'percent' | 'fixed'
  value: number
  maxDiscountVnd: number | null
  minSpendVnd: number
  startsAt: Date
  endsAt: Date
  usageLimit: number
  usedCount: number
  active: boolean
}

export type VoucherRefusal = 'inactive' | 'not-started' | 'ended' | 'used-up' | 'already-used' | 'below-minimum'

/**
 * Why a code cannot be used on this checkout, or null when it can: the first rule of design §5.3 that does not hold.
 * A code is on from the instant it starts and off from the instant it ends.
 * Each line refuses unless its rule holds, so a date or a count that cannot be compared refuses the code.
 */
export function refusalOf(voucher: Voucher, use: { subtotalVnd: number; at: Date; usedByBuyer: boolean }): VoucherRefusal | null {
  if (voucher.active !== true) return 'inactive'
  if (!(voucher.startsAt <= use.at)) return 'not-started'
  if (!(use.at < voucher.endsAt)) return 'ended'
  if (!(voucher.usedCount < voucher.usageLimit)) return 'used-up'
  if (use.usedByBuyer !== false) return 'already-used'
  if (!(dong(use.subtotalVnd) >= voucher.minSpendVnd)) return 'below-minimum'
  return null
}

/**
 * What a valid code takes off a checkout's item subtotal. A percentage is 1 to 100, rounded down to whole đồng and stopped by its cap;
 * a fixed amount is at least 1 ₫. No code takes off more than the subtotal, and none touches the shipping fee.
 */
export function discountOf(voucher: Voucher, subtotalVnd: number) {
  const known = voucher.kind === 'percent' || voucher.kind === 'fixed'
  const most = voucher.kind === 'percent' ? 100 : mostVnd
  if (!known || !Number.isInteger(voucher.value) || voucher.value < 1 || voucher.value > most)
    throw new RangeError(`not a voucher: ${String(voucher.kind)} ${voucher.value}`)
  if (voucher.kind === 'fixed') return Math.min(voucher.value, dong(subtotalVnd))
  return Math.min(portion(subtotalVnd, voucher.value, 100).whole, dong(voucher.maxDiscountVnd ?? subtotalVnd))
}

export const mostUses = 100_000
export type VoucherFault = 'kind' | 'value' | 'maxDiscountVnd' | 'minSpendVnd' | 'usageLimit' | 'dates'

/**
 * The first rule a new code breaks, named by the field that breaks it, or null when the code may be made. A percentage is a whole number from 1 to 100 and may carry a cap of at least 1 ₫;
 * a fixed amount is at least 1 ₫ and carries no cap; the minimum spend is an amount from 0; the code has from 1 to 100.000 uses; and it starts before it ends.
 * These are the rules discountOf and refusalOf lean on, so a code that passes here never makes them throw.
 */
export function faultOf(voucher: Pick<Voucher, 'kind' | 'value' | 'maxDiscountVnd' | 'minSpendVnd' | 'usageLimit' | 'startsAt' | 'endsAt'>): VoucherFault | null {
  const whole = (amount: unknown, least: number, most: number) => typeof amount === 'number' && Number.isInteger(amount) && amount >= least && amount <= most
  if (voucher.kind !== 'percent' && voucher.kind !== 'fixed') return 'kind'
  if (!whole(voucher.value, 1, voucher.kind === 'percent' ? 100 : mostVnd)) return 'value'
  if (voucher.maxDiscountVnd !== null && (voucher.kind !== 'percent' || !whole(voucher.maxDiscountVnd, 1, mostVnd))) return 'maxDiscountVnd'
  if (!whole(voucher.minSpendVnd, 0, mostVnd)) return 'minSpendVnd'
  if (!whole(voucher.usageLimit, 1, mostUses)) return 'usageLimit'
  if (!(voucher.startsAt instanceof Date && voucher.endsAt instanceof Date && voucher.startsAt < voucher.endsAt)) return 'dates'
  return null
}
