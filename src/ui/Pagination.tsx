import Link from 'next/link'

type PaginationProps = {
  page: number
  pages: number
  href: (page: number) => string
  labels: { nav: string; previous: string; next: string; status: string }
}

const cell = 'tap inline-flex min-h-control items-center font-medium'

export function Pagination({ page, pages, href, labels }: PaginationProps) {
  const step = (to: number, label: string) =>
    to >= 1 && to <= pages ? (
      <Link href={href(to)} className={`${cell} underline decoration-[1.5px] underline-offset-[5px] hover:text-pine`}>
        {label}
      </Link>
    ) : (
      <span aria-disabled="true" className={`${cell} text-muted`}>
        {label}
      </span>
    )
  return (
    <nav aria-label={labels.nav} className="flex items-center justify-between gap-4 border-t border-ink pt-2">
      {step(page - 1, labels.previous)}
      <span aria-current="page" className="font-serif text-lg">
        {labels.status}
      </span>
      {step(page + 1, labels.next)}
    </nav>
  )
}
