import { dong, portion } from './money'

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
 * Why a code cannot be used on this checkout, or null when it can: the first rule that does not hold.
 * A code is on from the instant it starts and off from the instant it ends. A value that cannot be compared refuses the code.
 */
export function refusalOf(voucher: Voucher, use: { subtotalVnd: number; at: Date; usedByBuyer: boolean }): VoucherRefusal | null {
  const rules: [VoucherRefusal, boolean][] = [
    ['inactive', voucher.active],
    ['not-started', voucher.startsAt <= use.at],
    ['ended', use.at < voucher.endsAt],
    ['used-up', voucher.usedCount < voucher.usageLimit],
    ['already-used', !use.usedByBuyer],
    ['below-minimum', dong(use.subtotalVnd) >= voucher.minSpendVnd],
  ]
  return rules.find(([, holds]) => !holds)?.[0] ?? null
}

/**
 * What a valid code takes off a checkout's item subtotal. A percentage is rounded down to whole đồng and stopped by its cap;
 * no code takes off more than the subtotal, and none touches the shipping fee.
 */
export function discountOf(voucher: Voucher, subtotalVnd: number) {
  if (voucher.kind === 'fixed') return Math.min(dong(voucher.value), dong(subtotalVnd))
  if (voucher.kind !== 'percent' || !Number.isInteger(voucher.value) || voucher.value < 1 || voucher.value > 100)
    throw new RangeError(`not a voucher: ${String(voucher.kind)} ${voucher.value}`)
  return Math.min(portion(subtotalVnd, voucher.value, 100).whole, dong(voucher.maxDiscountVnd ?? subtotalVnd))
}
