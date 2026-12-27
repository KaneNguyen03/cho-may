import { shopStatuses } from '../../domain/states'
import { dictionary } from '../../i18n/dictionaries'
import { fill } from '../../i18n/fill'
import type { Locale } from '../../i18n/locales'
import { longestDetail } from '../../server/data/audit'
import { Alert } from '../../ui/Alert'
import { ButtonLink } from '../../ui/Button'
import { EmptyState } from '../../ui/EmptyState'
import { List } from '../../ui/List'
import { StatusBadge } from '../../ui/StatusBadge'
import { Tabs } from '../../ui/Tabs'
import { CurrentInView } from '../catalog/CurrentInView'
import { only, shopTone } from '../seller/Home'
import { change } from './actions'
import { Change } from './Change'
import { AdminFrame, Portrait } from './Frame'
import { myShops } from './mine'
import { Said } from './Said'

type Asked = { locale: Locale; address: Promise<Record<string, unknown>> }

async function TheShops({ locale, address }: Asked) {
  const { admin, seller, refused } = dictionary(locale)
  const text = admin.shops
  const { status } = await address
  const mine = await myShops({ status })
  if (!('shops' in mine)) return <Alert tone="error">{refused.resting}</Alert>
  if (mine.refused) return null
  const to = (state?: string) => `/${locale}/admin/shops${state ? `?status=${state}` : ''}`
  const tabs = [
    { href: to(), label: fill(admin.tab, { label: admin.all, count: mine.held }), current: !mine.status },
    ...shopStatuses.filter((state) => mine.counts[state] || state === mine.status).map((state) => ({ href: to(state), label: fill(admin.tab, { label: seller.shopStatus[state], count: mine.counts[state] ?? 0 }), current: state === mine.status })),
  ]
  const said = { ...only(admin, ['moving', 'done']), said: { ...admin.said, missing: admin.said.gone, state: admin.said.moved } }
  const asked = { reason: text.reason, hint: admin.reasonHint, keep: text.keep, close: admin.close, longest: longestDetail }
  const rows = mine.shops.map((shop) => {
    const whose = <span className="sr-only">{fill(text.of, { name: shop.name })}</span>
    const send = { shop: shop.slug }
    const open = (label: string) => <Change act={change} send={{ do: 'openShop', ...send }} label={<>{label} {whose}</>} {...said} />
    const withAReason = (what: 'reject' | 'suspend') => (
      <Change
        act={change}
        send={{ do: `${what}Shop`, ...send }}
        label={<>{text[what]} {whose}</>}
        ask={{ ...asked, title: text[`${what}Title`], note: fill(text[`${what}Note`], { name: shop.name }), confirm: text[`${what}Confirm`] }}
        variant="quiet"
        {...said}
      />
    )
    return {
      key: shop.slug,
      cells: [
        <div key="shop" className="grid grid-cols-[3.5rem_1fr] items-center gap-4">
          <Portrait picture={shop.picture} name={shop.name} />
          <div className="min-w-0">
            <p className="font-serif text-lg/name font-semibold wrap-anywhere">{shop.name}</p>
            <p className="mt-0.5 text-sm text-muted wrap-anywhere">
              {fill(text.owner, { name: shop.owner })} · {shop.province}
            </p>
            <p className="mt-1 line-clamp-2 text-sm wrap-anywhere">{shop.description}</p>
          </div>
        </div>,
        <StatusBadge key="status" status={shopTone[shop.status]}>
          {seller.shopStatus[shop.status]}
        </StatusBadge>,
        <p key="figures" className="text-sm">
          {fill(text.products, { count: shop.products })}
          <span className="block text-muted">{fill(text.openOrders, { count: shop.openOrders })}</span>
        </p>,
        <div key="act" className="grid gap-2">
          {shop.status === 'pending' && open(text.approve)}
          {shop.status === 'pending' && withAReason('reject')}
          {shop.status === 'active' && withAReason('suspend')}
          {shop.status === 'suspended' && open(text.reopen)}
          {shop.status === 'rejected' && <p className="text-sm text-muted">{text.waitsForOwner}</p>}
        </div>,
      ],
    }
  })
  const columns = [{ label: text.columns.shop, wide: true }, { label: text.columns.status }, { label: text.columns.figures }, { label: text.columns.actions, wide: true, end: true }]
  return (
    <>
      <p className="max-w-[40em] text-lg">{text.lede}</p>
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
    </>
  )
}

export function ShopList({ locale, address }: Asked) {
  return (
    <AdminFrame locale={locale} part="shops" title={dictionary(locale).admin.shops.title}>
      <TheShops locale={locale} address={address} />
    </AdminFrame>
  )
}
