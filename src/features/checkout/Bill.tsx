import type { ReactNode } from 'react'
import { dictionary } from '../../i18n/dictionaries'
import { fill } from '../../i18n/fill'
import type { Locale } from '../../i18n/locales'
import { Photo } from '../../ui/Photo'
import { kickerLine } from '../catalog/ListingView'
import { photo } from '../home/photos'

type Sums = { subtotalVnd: number; discountVnd?: number; shippingVnd: number; totalVnd: number }
type Line = { slug: string; title: string; titleEn: string | null; photo: string | null; alt: string | null; quantity: number; unitPriceVnd: number; lineTotalVnd: number }
type ShopOrderProps = { locale: Locale; order: Sums & { shop: string; shopName: string; code?: string | null }; lines: Line[]; children?: ReactNode }

const row = 'flex items-baseline justify-between gap-4'
export const written = (locale: Locale) => (vnd: number) => vnd.toLocaleString(locale, { style: 'currency', currency: 'VND' })

function Fees({ locale, sums, total, count, code }: { locale: Locale; sums: Sums; total: ReactNode; count?: number; code?: string | null }) {
  const { checkout: text, catalog } = dictionary(locale)
  const dong = written(locale)
  return (
    <dl className="mt-3 grid gap-1.5">
      <div className={row}>
        <dt>
          {text.items} {count !== undefined && <span className="text-sm text-muted">({fill(count === 1 ? catalog.countedOne : catalog.counted, { count })})</span>}
        </dt>
        <dd>{dong(sums.subtotalVnd)}</dd>
      </div>
      <div className={row}>
        <dt>{text.shipping}</dt>
        <dd>{sums.shippingVnd > 0 ? dong(sums.shippingVnd) : text.free}</dd>
      </div>
      {Boolean(sums.discountVnd) && (
        <div className={row}>
          <dt>{code ? fill(text.discountBy, { code }) : text.discount}</dt>
          <dd className="font-medium text-pine">−{dong(sums.discountVnd ?? 0)}</dd>
        </div>
      )}
      {total}
    </dl>
  )
}

/** One shop's order as the server priced it: its lines with their photographs, then its items, its delivery fee and its total. */
export function ShopOrder({ locale, order, lines, children }: ShopOrderProps) {
  const { checkout: text, catalog } = dictionary(locale)
  const dong = written(locale)
  const total = (
    <div className={`${row} font-semibold`}>
      <dt>{text.shopTotal}</dt>
      <dd>{dong(order.totalVnd)}</dd>
    </div>
  )
  return (
    <section aria-labelledby={`don-${order.shop}`}>
      <p className={kickerLine}>{catalog.shop}</p>
      <h3 id={`don-${order.shop}`} className="border-b border-line pb-1.5 font-serif text-xl/name font-semibold">
        {order.shopName}
      </h3>
      {children}
      <ul className="divide-y divide-line">
        {lines.map((line) => {
          const picture = photo(line.photo ?? '')
          return (
            <li key={line.slug} className="grid grid-cols-[4rem_1fr_auto] gap-3 py-3">
              <div>{picture && <Photo photo={picture.src} srcSet={picture.srcSet} sizes="64px" alt={line.alt ?? ''} width={400} height={500} className="aspect-4/5 w-full rounded-md bg-line object-cover" />}</div>
              <div className="min-w-0">
                <p className="font-serif text-base/name font-medium">{(locale === 'en' && line.titleEn) || line.title}</p>
                <p className="mt-1 text-sm text-muted">
                  {dong(line.unitPriceVnd)} · {fill(text.times, { count: line.quantity })}
                </p>
              </div>
              <p className="font-semibold">{dong(line.lineTotalVnd)}</p>
            </li>
          )
        })}
      </ul>
      <div className="border-t border-line text-md">
        <Fees locale={locale} sums={order} total={total} code={order.code} />
      </div>
    </section>
  )
}

/** The sums of a whole checkout: items, delivery and what is to pay, with how many orders it becomes. */
export function Totals({ locale, sums, count, orders, code }: { locale: Locale; sums: Sums; count: number; orders: number; code?: string }) {
  const { checkout: text } = dictionary(locale)
  const total = (
    <div className={`${row} mt-2 border-t border-line pt-3`}>
      <dt className="font-semibold">{text.total}</dt>
      <dd className="font-serif text-2xl/display font-semibold">{written(locale)(sums.totalVnd)}</dd>
    </div>
  )
  return (
    <>
      <Fees locale={locale} sums={sums} total={total} count={count} code={code} />
      <p className="mt-2 text-sm text-muted">
        {fill(orders === 1 ? text.ordersOne : text.orders, { count: orders })}. {text.perShop}
      </p>
    </>
  )
}
