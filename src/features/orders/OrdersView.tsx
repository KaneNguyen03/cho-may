import { Suspense } from 'react'
import { orderStatuses } from '../../domain/states'
import { dictionary } from '../../i18n/dictionaries'
import { fill } from '../../i18n/fill'
import type { Locale } from '../../i18n/locales'
import { Alert } from '../../ui/Alert'
import { Breadcrumbs } from '../../ui/Breadcrumbs'
import { ButtonLink } from '../../ui/Button'
import { EmptyState } from '../../ui/EmptyState'
import { Pagination } from '../../ui/Pagination'
import { Photo } from '../../ui/Photo'
import { Skeleton } from '../../ui/Skeleton'
import { StatusBadge } from '../../ui/StatusBadge'
import { Tabs } from '../../ui/Tabs'
import { CurrentInView } from '../catalog/CurrentInView'
import { kickerLine, page } from '../catalog/ListingView'
import { written } from '../checkout/Bill'
import { photo } from '../home/photos'
import { myOrderList } from './mine'

type Asked = { locale: Locale; address: Promise<Record<string, unknown>> }

const dated = { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Ho_Chi_Minh' } as const

/** A moment as the market's own clock shows it, whatever clock the server keeps. */
export const timeOf = (locale: Locale) => (moment: Date) => moment.toLocaleString(locale, dated)

async function TheVisitorsOrders({ locale, address }: Asked) {
  const { orders: text, catalog, home, refused } = dictionary(locale)
  const { status, page: number } = await address
  const mine = await myOrderList({ status, page: number })
  if (!('orders' in mine)) return <Alert tone="error">{refused.resting}</Alert>
  if ('refused' in mine && mine.refused === 'role') return <Alert>{refused.role}</Alert>
  if (mine.held === 0)
    return (
      <EmptyState title={text.emptyTitle} action={<ButtonLink href={`/${locale}`}>{home.browse}</ButtonLink>}>
        {text.emptyNote}
      </EmptyState>
    )
  const [dong, when] = [written(locale), timeOf(locale)]
  const to = (state?: string, at = 1) => {
    const asked = new URLSearchParams({ ...(state && { status: state }), ...(at > 1 && { page: String(at) }) })
    return `/${locale}/orders${asked.size > 0 ? `?${asked}` : ''}`
  }
  const inUse = orderStatuses.filter((state) => mine.counts[state] || state === mine.status)
  const tabs = [
    { href: to(), label: fill(text.tab, { label: text.all, count: mine.held }), current: !mine.status },
    ...inUse.map((state) => ({ href: to(state), label: fill(text.tab, { label: text.status[state], count: mine.counts[state] ?? 0 }), current: state === mine.status })),
  ]
  return (
    <>
      <CurrentInView>
        <Tabs label={text.tabs} tabs={tabs} />
      </CurrentInView>
      {mine.orders.length === 0 && (
        <div className="mt-6">
          <EmptyState title={text.noneTitle} action={<ButtonLink href={to()}>{text.all}</ButtonLink>}>
            {text.noneNote}
          </EmptyState>
        </div>
      )}
      <ul className="divide-y divide-line">
        {mine.orders.map((order) => {
          const [first, ...rest] = order.items
          const picture = photo(first.photo ?? '')
          const name = (locale === 'en' && first.titleEn) || first.title
          const units = order.items.reduce((sum, item) => sum + item.quantity, 0)
          const placed = fill(text.placedAt, { at: when(order.placedAt) })
          return (
            <li key={order.id} className="grid grid-cols-[5.5rem_1fr] gap-4 py-5 lg:grid-cols-[7rem_1fr] lg:gap-6">
              <div>{picture && <Photo photo={picture.src} srcSet={picture.srcSet} sizes="112px" alt={first.alt ?? ''} width={400} height={500} className="aspect-4/5 w-full rounded-md bg-line object-cover" />}</div>
              <div className="min-w-0">
                <p className={kickerLine}>{catalog.shop}</p>
                <h2 className="font-serif text-xl/name font-semibold">{order.shopName}</h2>
                <p className="mt-1">{rest.length > 0 ? fill(text.andMore, { name, count: rest.length }) : name}</p>
                <p className="mt-1 text-sm text-muted">
                  {placed} · {fill(units === 1 ? catalog.countedOne : catalog.counted, { count: units })}
                </p>
                <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1">
                  <StatusBadge status={order.status}>{text.status[order.status]}</StatusBadge>
                  <span>
                    {text.total} <span className="font-semibold">{dong(order.totalVnd)}</span>
                  </span>
                </p>
                <ButtonLink href={`/${locale}/orders/detail?id=${order.id}`} variant="quiet">
                  {text.view}{' '}
                  <span className="sr-only">
                    {order.shopName}, {placed}
                  </span>
                </ButtonLink>
              </div>
            </li>
          )
        })}
      </ul>
      {mine.pages > 1 && (
        <Pagination
          page={mine.page}
          pages={mine.pages}
          href={(at) => to(mine.status, at)}
          labels={{ nav: catalog.pages, previous: catalog.previous, next: catalog.next, status: fill(catalog.page, { page: mine.page, pages: mine.pages }) }}
        />
      )}
    </>
  )
}

export function OrdersView({ locale, address }: Asked) {
  const { orders: text, catalog } = dictionary(locale)
  return (
    <main id="main" className={page}>
      <Breadcrumbs label={catalog.trail} trail={[{ href: `/${locale}`, label: catalog.home }, { label: text.crumb }]} />
      <h1 className="mt-3 font-serif text-4xl/display font-semibold tracking-[-0.02em]">{text.title}</h1>
      <div className="mt-6">
        <Suspense
          fallback={
            <div aria-busy="true">
              <p role="status" className="sr-only">
                {text.loading}
              </p>
              <noscript>
                <p className="text-lg">{text.needsScript}</p>
              </noscript>
              <Skeleton className="h-12" />
              <Skeleton className="mt-4 h-36" />
              <Skeleton className="mt-4 h-36" />
            </div>
          }
        >
          <TheVisitorsOrders locale={locale} address={address} />
        </Suspense>
      </div>
    </main>
  )
}
