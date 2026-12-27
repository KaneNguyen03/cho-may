import Link from 'next/link'

type TabsProps = { label: string; tabs: { href: string; label: string; current?: boolean }[] }

export function Tabs({ label, tabs }: TabsProps) {
  return (
    <nav aria-label={label} className="border-b border-line">
      <ul className="flex overflow-x-auto mask-r-from-[calc(100%-4rem)] pr-16 [scrollbar-width:none] data-[scrolled=true]:mask-l-from-[calc(100%-2.5rem)]">
        {tabs.map((tab) => (
          <li key={tab.label}>
            <Link
              href={tab.href}
              aria-current={tab.current ? 'page' : undefined}
              className="tap inline-flex min-h-control items-center justify-center border-b-2 border-transparent px-4 whitespace-nowrap text-muted -outline-offset-3 hover:text-ink aria-[current=page]:border-pine aria-[current=page]:font-semibold aria-[current=page]:text-ink motion-safe:transition-colors"
            >
              {tab.label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  )
}
