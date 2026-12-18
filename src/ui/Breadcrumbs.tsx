import Link from 'next/link'

type BreadcrumbsProps = { label: string; trail: { href?: string; label: string }[] }

export function Breadcrumbs({ label, trail }: BreadcrumbsProps) {
  return (
    <nav aria-label={label}>
      <ol className="flex flex-wrap items-center text-sm text-muted">
        {trail.map((crumb) => (
          <li key={crumb.label} className="inline-flex items-center not-first:before:px-2 not-first:before:content-['/'_/_'']">
            {crumb.href ? (
              <Link
                href={crumb.href}
                className="tap inline-flex items-center justify-center underline-offset-4 hover:text-ink hover:underline"
              >
                {crumb.label}
              </Link>
            ) : (
              <span aria-current="page" className="text-ink">
                {crumb.label}
              </span>
            )}
          </li>
        ))}
      </ol>
    </nav>
  )
}
