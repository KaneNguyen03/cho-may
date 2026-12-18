import type { ReactNode } from 'react'

type EmptyStateProps = { title: string; children: ReactNode; action?: ReactNode }

export function EmptyState({ title, children, action }: EmptyStateProps) {
  return (
    <div className="border-y border-line px-5 py-12 text-center">
      <p className="font-serif text-2xl/display font-semibold">{title}</p>
      <p className="mx-auto mt-3 max-w-[34em] text-muted">{children}</p>
      {action && <div className="mt-6">{action}</div>}
    </div>
  )
}
