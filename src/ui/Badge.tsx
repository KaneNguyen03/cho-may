import type { ReactNode } from 'react'

const tones = { ochre: 'bg-ochre text-ink', wash: 'bg-wash text-ink' }

type BadgeProps = { tone?: keyof typeof tones; count?: boolean; className?: string; children: ReactNode }

export function Badge({ tone = 'ochre', count = false, className = '', children }: BadgeProps) {
  const shape = count ? 'h-5 min-w-5 rounded-full px-1 text-xs/5' : 'rounded-sm px-2 py-0.5 text-sm'
  return <span className={`inline-block text-center font-semibold ${shape} ${tones[tone]} ${className}`}>{children}</span>
}
