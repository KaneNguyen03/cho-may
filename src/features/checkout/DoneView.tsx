import { Suspense } from 'react'
import { dictionary } from '../../i18n/dictionaries'
import { fill } from '../../i18n/fill'
import type { Locale } from '../../i18n/locales'
import { Alert } from '../../ui/Alert'
import { Badge } from '../../ui/Badge'
import { Breadcrumbs } from '../../ui/Breadcrumbs'
import { ButtonLink } from '../../ui/Button'
import { CheckoutSteps } from '../../ui/CheckoutSteps'
import { Skeleton } from '../../ui/Skeleton'
import { kickerLine, page } from '../catalog/ListingView'
import { ShopOrder, written } from './Bill'
import { stepsOf } from './CheckoutView'
import { myOrders } from './mine'

type Asked = { locale: Locale; address: Promise<Record<string, unknown>> }

const title = 'font-serif text-4xl/display font-semibold tracking-[-0.02em]'
const heading = 'border-b border-ink pb-1.5 font-serif text-2xl/display font-semibold'

/** The page for an order or a checkout that is not the visitor's own, or is not at all: one answer for both, with status 200 like every page that is not found here. */
export function Missing({ locale, resting }: { locale: Locale; resting: boolean }) {
  const { checkout: text, notFound, refused } = dictionary(locale)
  return (
    <main id="main" className={page}>
      <h1 className={`mt-8 ${title}`}>{text.missingTitle}</h1>
      {resting ? <div className="mt-4"><Alert tone="error">{refused.resting}</Alert></div> : <p className="mt-4 max-w-[34em] text-lg">{text.missingNote}</p>}
      <p className="mt-6">
        <ButtonLink href={`/${locale}`}>{notFound.home}</ButtonLink>
      </p>
    </main>
  )
}

async function TheVisitorsOrders({ locale, address }: Asked) {
  const { checkout: text, catalog } = dictionary(locale)
  const mine = await myOrders((await address).id)
  if (!mine || !('orders' in mine) || mine.orders.length === 0) return <Missing locale={locale} resting={Boolean(mine && !('orders' in mine))} />
  const { orders, balanceVnd } = mine
  const [{ recipient, phone, addressLine, province }] = orders
  const dong = written(locale)
  const due = dong(orders.reduce((sum, order) => sum + order.totalVnd, 0))
  const paid = balanceVnd === undefined ? fill(text.paidCod, { amount: due }) : fill(text.paidWallet, { amount: due, left: dong(balanceVnd) })
  const states: Record<string, string | undefined> = { pending: text.pending, unpaid: text.unpaid, paid: text.paid }
  return (
    <main id="main" className={page}>
      <Breadcrumbs label={catalog.trail} trail={[{ href: `/${locale}`, label: catalog.home }, { label: text.pageTitle }]} />
      <p className={`mt-3 ${kickerLine}`}>{text.doneKicker}</p>
      <h1 className={`mt-1 ${title}`}>{text.doneTitle}</h1>
      <div className="mt-4">
        <CheckoutSteps label={text.steps} steps={stepsOf(locale)} current={2} />
      </div>
      <p className="mt-6 max-w-[40em] text-lg">{fill(orders.length === 1 ? text.doneLedeOne : text.doneLede, { count: orders.length })}</p>
      <div className="mt-8 grid gap-10 lg:grid-cols-[1fr_22rem] lg:items-start lg:gap-16">
        <section aria-labelledby="don-hang">
          <h2 id="don-hang" className={heading}>
            {text.yourOrder}
          </h2>
          <div className="mt-5 grid gap-8">
            {orders.map((order) => (
              <ShopOrder key={order.id} locale={locale} order={order} lines={order.items}>
                <p className="flex flex-wrap gap-2 pt-3">
                  {[order.status, order.paymentStatus].map((state) => states[state] && <Badge key={state} tone="wash">{states[state]}</Badge>)}
                </p>
              </ShopOrder>
            ))}
          </div>
        </section>
        <section aria-labelledby="giao-den" className="border-y border-ink py-5 lg:sticky lg:top-6">
          <h2 id="giao-den" className="font-serif text-xl/name font-semibold">
            {text.shipTo}
          </h2>
          <p className="mt-3 font-semibold">{recipient}</p>
          <p>{phone}</p>
          <p>
            {addressLine}, {province}
          </p>
          <p className="mt-4 border-t border-line pt-3">{paid}</p>
          <ButtonLink href={`/${locale}/orders`} className="mt-4 w-full">
            {text.toOrders}
          </ButtonLink>
          <ButtonLink href={`/${locale}`} variant="quiet" className="mt-1 w-full">
            {text.again}
          </ButtonLink>
        </section>
      </div>
    </main>
  )
}

export function DoneView({ locale, address }: Asked) {
  const text = dictionary(locale).checkout
  return (
    <Suspense
      fallback={
        <main id="main" aria-busy="true" className={page}>
          <p role="status" className="sr-only">
            {text.doneLoading}
          </p>
          <noscript>
            <p className="mt-3 text-lg">{text.needsScript}</p>
          </noscript>
          <Skeleton className="mt-8 h-10 w-72" />
          <Skeleton className="mt-6 h-36" />
          <Skeleton className="mt-4 h-36" />
        </main>
      }
    >
      <TheVisitorsOrders locale={locale} address={address} />
    </Suspense>
  )
}
