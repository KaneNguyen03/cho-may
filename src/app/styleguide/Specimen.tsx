import type { ReactNode } from 'react'

export const wrap = 'mx-auto max-w-290 px-5 lg:px-8'

export function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className={`${wrap} pt-10 lg:pt-18`}>
      <h2 className="border-b border-ink pb-1.5 font-serif text-3xl/display font-semibold tracking-[-0.01em] lg:text-4xl/display">
        {title}
      </h2>
      {children}
    </section>
  )
}

type SpecimenProps = { name: string; className?: string; children: ReactNode }

export function Specimen({
  name,
  className = 'flex flex-wrap items-center gap-x-6 gap-y-4',
  children,
}: SpecimenProps) {
  return (
    <div className="pt-6">
      <h3 className="pb-3 text-xs font-semibold tracking-[0.12em] text-muted uppercase">{name}</h3>
      <div className={className}>{children}</div>
    </div>
  )
}
