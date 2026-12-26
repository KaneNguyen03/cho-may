import Link from 'next/link'
import type { ReactNode } from 'react'
import { Badge } from './Badge'
import { HeaderQuery } from './HeaderQuery'

type ToolsProps = {
  hrefs: { account: string; cart: string }
  labels: { account: string; cart: string; cartSummary: string }
  cartCount: number
}

type HeaderProps = {
  hrefs: ToolsProps['hrefs'] & { home: string; search: string }
  labels: ToolsProps['labels'] & { home: string; search: string; placeholder: string; submit: string; tools: string }
  cartCount: number
  tools?: ReactNode
  children?: ReactNode
}

const icon = {
  viewBox: '0 0 24 24',
  width: 24,
  height: 24,
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.8,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
  'aria-hidden': true,
} as const

const tool = 'tap relative inline-flex min-h-control min-w-control items-center justify-center gap-2 text-md font-medium'
const toolLabel = 'sr-only lg:not-sr-only'

export function HeaderTools({ hrefs, labels, cartCount }: ToolsProps) {
  return (
    <>
      <Link href={hrefs.account} className={tool}>
        <svg {...icon}>
          <circle cx="12" cy="8" r="3.5" />
          <path d="M5 20c1-4 4-5.5 7-5.5s6 1.5 7 5.5" />
        </svg>
        <span className={toolLabel}>
          <span className="block max-w-40 truncate">{labels.account}</span>
        </span>
      </Link>
      <Link href={hrefs.cart} aria-label={labels.cartSummary} className={tool}>
        <svg {...icon}>
          <path d="M4 10h16l-1.6 9a1.5 1.5 0 0 1-1.5 1.2H7.1a1.5 1.5 0 0 1-1.5-1.2L4 10z" />
          <path d="m8 10 3-6m5 6-3-6M9.5 13.5V17m2.5-3.5V17m2.5-3.5V17" />
        </svg>
        <span className={toolLabel}>{labels.cart}</span>{' '}
        {cartCount > 0 && (
          <Badge count className="absolute top-1 right-0 lg:static">
            {cartCount}
          </Badge>
        )}
      </Link>
    </>
  )
}

export function Header({ hrefs, labels, cartCount, tools, children }: HeaderProps) {
  return (
    <header className="border-b border-line">
      <div className="mx-auto grid max-w-290 grid-cols-[1fr_auto] items-center gap-x-3 gap-y-1 px-5 pt-2 pb-3.5 lg:grid-cols-[auto_minmax(0,520px)_auto] lg:justify-between lg:gap-8 lg:px-8 lg:py-4">
        <Link
          href={hrefs.home}
          aria-label={labels.home}
          className="tap inline-flex min-h-control items-center justify-self-start font-serif text-3xl/none font-semibold tracking-[-0.01em] text-pine italic lg:text-4xl/none"
        >
          Chợ Mây
        </Link>
        <form
          role="search"
          action={hrefs.search}
          className="col-span-2 row-start-2 flex overflow-hidden rounded-sm border-[1.5px] border-ink bg-card focus-within:outline-3 focus-within:outline-offset-3 focus-within:outline-pine lg:col-span-1 lg:col-start-2 lg:row-start-1"
        >
          <HeaderQuery
            aria-label={labels.search}
            placeholder={labels.placeholder}
            className="tap h-control min-w-0 flex-1 px-3.5 outline-none placeholder:text-muted"
          />
          <button
            type="submit"
            aria-label={labels.submit}
            className="tap grid w-13 place-items-center bg-pine text-on-pine focus-visible:-outline-offset-5 focus-visible:outline-ochre"
          >
            <svg {...icon}>
              <circle cx="11" cy="11" r="6.5" />
              <path d="m16 16 5 5" />
            </svg>
          </button>
        </form>
        <nav aria-label={labels.tools} className="col-start-2 row-start-1 flex gap-1 lg:col-start-3 lg:gap-5">
          {children}
          {tools ?? <HeaderTools hrefs={hrefs} labels={labels} cartCount={cartCount} />}
        </nav>
      </div>
    </header>
  )
}
