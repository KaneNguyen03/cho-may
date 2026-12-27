import { orderStatuses } from '../../domain/states'
import { dictionary } from '../../i18n/dictionaries'
import { fill } from '../../i18n/fill'
import type { Locale } from '../../i18n/locales'
import { Alert } from '../../ui/Alert'
import { ButtonLink } from '../../ui/Button'
import { EmptyState } from '../../ui/EmptyState'
import { List } from '../../ui/List'
import { Pagination } from '../../ui/Pagination'
import { Photo } from '../../ui/Photo'
import { StatusBadge } from '../../ui/StatusBadge'
import { Tabs } from '../../ui/Tabs'
import { CurrentInView } from '../catalog/CurrentInView'
import { written } from '../checkout/Bill'
import { photo } from '../home/photos'
import { timeOf } from '../orders/OrdersView'
import { notSelling, SellerFrame } from './Frame'
import { myShopOrders } from './mine'

type Asked = { locale: Locale; address: Promise<Record<string, unknown>> }

async function TheShopsOrders({ locale, address }: Asked) {
  const { seller: text, orders: words, catalog, refused } = dictionary(locale)
  const allowed = await notSelling(locale)
  if ('instead' in allowed) return allowed.instead
  const { status, page: number } = await address
  const mine = await myShopOrders({ status, page: number })
  if (!('orders' in mine)) return <Alert tone="error">{refused.resting}</Alert>
  if (mine.held === 0) return <EmptyState title={text.ordersEmptyTitle}>{text.ordersEmptyNote}</EmptyState>
  const [dong, when] = [written(locale), timeOf(locale)]
  const to = (state?: string, at = 1) => {
    const asked = new URLSearchParams({ ...(state && { status: state }), ...(at > 1 && { page: String(at) }) })
    return `/${locale}/seller/orders${asked.size > 0 ? `?${asked}` : ''}`
  }
  const inUse = orderStatuses.filter((state) => mine.counts[state] || state === mine.status)
  const tabs = [
    { href: to(), label: fill(text.tab, { label: text.all, count: mine.held }), current: !mine.status },
    ...inUse.map((state) => ({ href: to(state), label: fill(text.tab, { label: words.status[state], count: mine.counts[state] ?? 0 }), current: state === mine.status })),
  ]
  const rows = mine.orders.map((order) => {
    const [first, ...rest] = order.items
    const picture = photo(first.photo ?? '')
    const name = (locale === 'en' && first.titleEn) || first.title
    const placed = when(order.placedAt)
    return {
      key: order.id,
      cells: [
        <div key="order" className="grid grid-cols-[4rem_1fr] items-center gap-4">
          <div>{picture && <Photo photo={picture.src} srcSet={picture.srcSet} sizes="64px" alt={first.alt ?? ''} width={400} height={500} className="aspect-4/5 w-full rounded-md bg-line object-cover" />}</div>
          <div className="min-w-0">
            <p className="font-serif text-lg/name font-semibold wrap-anywhere">{rest.length > 0 ? fill(words.andMore, { name, count: rest.length }) : name}</p>
            <p className="mt-0.5 text-sm text-muted wrap-anywhere">{fill(text.sentTo, { recipient: order.recipient, province: order.province })}</p>
          </div>
        </div>,
        <StatusBadge key="status" status={order.status}>
          {words.status[order.status]}
        </StatusBadge>,
        <span key="total" className="font-semibold">
          {dong(order.totalVnd)}
        </span>,
        <span key="placed" className="text-sm">
          {placed}
        </span>,
        <ButtonLink key="view" href={`/${locale}/seller/orders/detail?id=${order.id}`} variant="quiet">
          {text.viewOrder} <span className="sr-only">{fill(text.viewOrderOf, { recipient: order.recipient, at: placed })}</span>
        </ButtonLink>,
      ],
    }
  })
  const columns = [{ label: text.orderColumns.order, wide: true }, { label: text.orderColumns.status, wide: true }, { label: text.orderColumns.total }, { label: text.orderColumns.placed }, { label: text.orderColumns.actions, wide: true, end: true }]
  return (
    <>
      <CurrentInView>
        <Tabs label={text.orderTabs} tabs={tabs} />
      </CurrentInView>
      <div className="mt-6">
        {rows.length === 0 ? (
          <EmptyState title={text.ordersNoneTitle} action={<ButtonLink href={to()}>{text.all}</ButtonLink>}>
            {text.ordersNoneNote}
          </EmptyState>
        ) : (
          <List label={text.ordersTitle} columns={columns} rows={rows} />
        )}
      </div>
      {mine.pages > 1 && (
        <div className="mt-6">
          <Pagination
            page={mine.page}
            pages={mine.pages}
            href={(at) => to(mine.status, at)}
            labels={{ nav: catalog.pages, previous: catalog.previous, next: catalog.next, status: fill(catalog.page, { page: mine.page, pages: mine.pages }) }}
          />
        </div>
      )}
    </>
  )
}

export function OrderList({ locale, address }: Asked) {
  return (
    <SellerFrame locale={locale} part="orders" title={dictionary(locale).seller.ordersTitle}>
      <TheShopsOrders locale={locale} address={address} />
    </SellerFrame>
  )
}
