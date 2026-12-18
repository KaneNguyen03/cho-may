import type { ReactNode } from 'react'

const tones = {
  info: { role: 'status', rule: 'border-pine', title: 'text-pine' },
  error: { role: 'alert', rule: 'border-brick', title: 'text-brick' },
}

type AlertProps = { tone?: keyof typeof tones; title?: string; children: ReactNode }

export function Alert({ tone = 'info', title, children }: AlertProps) {
  return (
    <div role={tones[tone].role} className={`border-l-3 bg-card px-4 py-3 ${tones[tone].rule}`}>
      {title && <p className={`font-semibold ${tones[tone].title}`}>{title}</p>}
      <p>{children}</p>
    </div>
  )
}
