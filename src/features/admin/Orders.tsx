import { orderStatuses } from '../../domain/states'
import { dictionary } from '../../i18n/dictionaries'
import { fill } from '../../i18n/fill'
import type { Locale } from '../../i18n/locales'
import { longestReason } from '../../server/data/orders'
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
import { only } from '../seller/Home'
import { change } from './actions'
import { Change } from './Change'
import { AdminFrame } from './Frame'
import { myOrders } from './mine'
import { Said } from './Said'

type Asked = { locale: Locale; address: Promise<Record<string, unknown>> }

async function EveryOrder({ locale, address }: Asked) {
  const { admin, orders: words, catalog, refused } = dictionary(locale)
  const text = admin.orders
  const { status, page: number } = await address
  const mine = await myOrders({ status, page: number })
  if (!('orders' in mine)) return <Alert tone="error">{refused.resting}</Alert>
  if ('refused' in mine) return null
  const lede = <p className="max-w-[40em] text-lg">{text.lede}</p>
  const held = orderStatuses.reduce((sum, state) => sum + (mine.counts[state] ?? 0), 0)
  if (held === 0)
    return (
      <>
        {lede}
        <div className="mt-6">
          <EmptyState title={text.emptyTitle}>{text.emptyNote}</EmptyState>
        </div>
      </>
    )
  const [dong, when] = [written(locale), timeOf(locale)]
  const to = (state?: string, at = 1) => {
    const asked = new URLSearchParams({ ...(state && { status: state }), ...(at > 1 && { page: String(at) }) })
    return `/${locale}/admin/orders${asked.size > 0 ? `?${asked}` : ''}`
  }
  const tabs = [
    { href: to(), label: fill(admin.tab, { label: admin.all, count: held }), current: !mine.status },
    ...orderStatuses.filter((state) => mine.counts[state] || state === mine.status).map((state) => ({ href: to(state), label: fill(admin.tab, { label: words.status[state], count: mine.counts[state] ?? 0 }), current: state === mine.status })),
  ]
  const said = { ...only(admin, ['moving', 'done']), said: { ...admin.said, missing: admin.said.gone, state: admin.said.moved } }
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
            <p className="mt-0.5 text-sm text-muted wrap-anywhere">{fill(text.from, { shop: order.shopName, recipient: order.recipient, province: order.province })}</p>
            {order.status === 'cancelled' && order.cancelReason && <p className="mt-0.5 text-sm text-brick wrap-anywhere">{fill(text.reasonWas, { reason: order.cancelReason })}</p>}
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
        order.cancellable ? (
          <Change
            key="act"
            act={change}
            send={{ do: 'cancelOrder', order: order.id }}
            label={<>{text.cancel} <span className="sr-only">{fill(text.of, { recipient: order.recipient, at: placed })}</span></>}
            ask={{ title: text.cancelTitle, note: fill(text.cancelNote, { recipient: order.recipient, shop: order.shopName }), reason: text.reason, hint: admin.reasonHint, confirm: text.cancelConfirm, keep: text.keep, close: admin.close, longest: longestReason }}
            variant="quiet"
            {...said}
          />
        ) : (
          <span key="act" />
        ),
      ],
    }
  })
  const columns = [{ label: text.columns.order, wide: true }, { label: text.columns.status, wide: true }, { label: text.columns.total }, { label: text.columns.placed }, { label: text.columns.actions, wide: true, end: true }]
  return (
    <>
      {lede}
      <div className="mt-6">
        <CurrentInView>
          <Tabs label={text.tabs} tabs={tabs} />
        </CurrentInView>
      </div>
      <div className="mt-6">
        <Said>
          {rows.length === 0 ? (
            <EmptyState title={text.noneTitle} action={<ButtonLink href={to()}>{admin.all}</ButtonLink>}>
              {text.noneNote}
            </EmptyState>
          ) : (
            <List label={text.title} columns={columns} rows={rows} />
          )}
        </Said>
      </div>
      {mine.pages > 1 && (
        <div className="mt-6">
          <Pagination page={mine.page} pages={mine.pages} href={(at) => to(mine.status, at)} labels={{ nav: catalog.pages, previous: catalog.previous, next: catalog.next, status: fill(catalog.page, { page: mine.page, pages: mine.pages }) }} />
        </div>
      )}
    </>
  )
}

export function AllOrders({ locale, address }: Asked) {
  return (
    <AdminFrame locale={locale} part="orders" title={dictionary(locale).admin.orders.title}>
      <EveryOrder locale={locale} address={address} />
    </AdminFrame>
  )
}
