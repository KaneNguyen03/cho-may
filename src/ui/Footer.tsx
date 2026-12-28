import Link from 'next/link'
import type { ReactNode } from 'react'

type FooterProps = {
  tagline: string
  columns: { title: string; links: { href: string; label: string }[] }[]
  credits?: { href: string; label: string }
  builtBy?: { label: string; name: string; site: string; source: { href: string; label: string } }
  children: ReactNode
}

const outside = 'tap inline-flex items-center underline underline-offset-4 hover:text-pine'

export function Footer({ tagline, columns, credits, builtBy, children }: FooterProps) {
  return (
    <footer className="border-t border-ink bg-card pt-9 pb-7">
      <div className="mx-auto grid max-w-290 grid-cols-2 gap-x-4 gap-y-6 px-5 sm:grid-cols-[1.4fr_1fr_1fr_1fr] lg:px-8">
        <div className="col-span-full sm:col-auto">
          <p className="mb-2 font-serif text-2xl/none font-semibold tracking-[-0.01em] text-pine italic">Chợ Mây</p>
          <p>{tagline}</p>
        </div>
        {columns.map(({ title, links }) => (
          <nav key={title} aria-label={title}>
            <h2 className="mb-1 text-sm font-semibold tracking-[0.12em] text-pine uppercase">{title}</h2>
            <ul>
              {links.map(({ href, label }) => (
                <li key={label}>
                  <Link href={href} className="tap inline-flex items-center underline-offset-4 hover:underline">
                    {label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        ))}
        <p className="col-span-full border-t border-line pt-4 text-sm text-muted">
          {children}
          {credits && (
            <>
              {' '}
              <Link href={credits.href} className="underline underline-offset-2 hover:text-ink">
                {credits.label}
              </Link>
              .
            </>
          )}
        </p>
        {builtBy && (
          <p className="col-span-full -mt-5 text-sm text-muted">
            {builtBy.label}{' '}
            <a href={builtBy.site} className={`${outside} font-semibold text-ink`}>
              {builtBy.name}
            </a>
            {' · '}
            <a href={builtBy.source.href} className={outside}>
              {builtBy.source.label}
            </a>
          </p>
        )}
      </div>
    </footer>
  )
}
