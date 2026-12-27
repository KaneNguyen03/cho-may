import type { ReactNode } from 'react'

const tones = {
  pending: 'bg-wash text-ink',
  confirmed: 'bg-wash text-ink',
  shipping: 'bg-ochre text-ink',
  delivered: 'bg-pine text-on-pine',
  cancelled: 'bg-card text-brick outline-[1.5px] -outline-offset-[1.5px] outline-brick',
}

export type OrderState = keyof typeof tones

export function StatusBadge({ status, children }: { status: OrderState; children: ReactNode }) {
  return <span className={`inline-block rounded-sm px-2 py-0.5 text-sm font-semibold whitespace-nowrap ${tones[status]}`}>{children}</span>
}
