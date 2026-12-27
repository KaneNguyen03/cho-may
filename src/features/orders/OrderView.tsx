import { Suspense } from 'react'
import type { OrderStatus, Role } from '../../domain/states'
import { dictionary } from '../../i18n/dictionaries'
import { fill } from '../../i18n/fill'
import type { Locale } from '../../i18n/locales'
import { Alert } from '../../ui/Alert'
import { Badge } from '../../ui/Badge'
import { Breadcrumbs } from '../../ui/Breadcrumbs'
import { ButtonLink } from '../../ui/Button'
import { Skeleton } from '../../ui/Skeleton'
import { Stars } from '../../ui/Stars'
import { StatusBadge } from '../../ui/StatusBadge'
import { Timeline, type TimelineStep } from '../../ui/Timeline'
import { kickerLine, page } from '../catalog/ListingView'
import { Said } from '../admin/Said'
import { ShopOrder, written } from '../checkout/Bill'
import { Missing } from '../checkout/DoneView'
import { longestReview } from '../../server/data/reviews'
import { cancel, rate } from './actions'
import { CancelOrder } from './CancelOrder'
import { myOrder } from './mine'
import { timeOf } from './OrdersView'
import { RateItem } from './RateItem'

type Asked = { locale: Locale; address: Promise<Record<string, unknown>> }

const heading = 'border-b border-ink pb-1.5 font-serif text-2xl/display font-semibold'
const path = ['pending', 'confirmed', 'shipping', 'delivered'] as const

type Moved = { status: OrderStatus; events: { toStatus: OrderStatus; actorRole: Role; at: Date }[] }

/** The timeline of an order: the four steps of its way with the time each was reached, or, for a cancelled order, what happened to it and who cancelled. */
export function stepsOf(order: Moved, step: Record<OrderStatus, string>, cancelledBy: Record<Role, string>, when: (moment: Date) => string): TimelineStep[] {
  const moved = new Map(order.events.map((event) => [event.toStatus, when(event.at)]))
  if (order.status !== 'cancelled') return path.map((status, index) => ({ label: step[status], note: moved.get(status), state: status === order.status ? 'current' : index < path.findIndex((each) => each === order.status) ? 'done' : 'upcoming' }))
  return order.events.map((event) => ({
    label: step[event.toStatus],
    note: event.toStatus === 'cancelled' ? `${when(event.at)} · ${cancelledBy[event.actorRole]}` : when(event.at),
    state: event.toStatus === 'cancelled' ? 'stopped' : 'done',
  }))
}

async function TheVisitorsOrder({ locale, address }: Asked) {
  const { orders: text, checkout, catalog, refused } = dictionary(locale)
  const mine = await myOrder((await address).id)
  if (!mine || !('order' in mine) || !mine.order) return <Missing locale={locale} resting={Boolean(mine && !('order' in mine))} />
  const { order, balanceVnd } = mine
  const [dong, when] = [written(locale), timeOf(locale)]
  const [amount, left] = [dong(order.totalVnd), dong(balanceVnd ?? 0)]
  const steps = stepsOf(order, text.step, text.cancelledBy, when)
  const byWallet = order.paymentMethod === 'wallet'
  const paid = order.paymentStatus === 'refunded' ? text.refunded : order.status === 'cancelled' ? text.nothingDue : byWallet ? text.paidWallet : order.paymentStatus === 'paid' ? text.paidOnDelivery : text.dueCod
  const note = [fill(byWallet ? text.cancelWallet : text.cancelCod, { amount }), order.code ? fill(text.cancelCode, { code: order.code }) : ''].join(' ').trim()
  const { cancel: open, confirm, keep, close, cancelling } = text
  const rateWords = { rate: text.rate, title: text.rateTitle, stars: text.stars, words: text.words, wordsHint: text.wordsHint, send: text.send, sending: text.sending, close }
  const stars = [1, 2, 3, 4, 5].map((count) => fill(count === 1 ? text.starsOne : text.starsOf, { count }))
  return (
    <main id="main" className={page}>
      <Breadcrumbs label={catalog.trail} trail={[{ href: `/${locale}`, label: catalog.home }, { href: `/${locale}/orders`, label: text.crumb }, { label: order.shopName }]} />
      <p className={`mt-3 ${kickerLine}`}>{text.kicker}</p>
      <h1 tabIndex={-1} className="mt-1 font-serif text-4xl/display font-semibold tracking-[-0.02em]">
        {fill(text.from, { shop: order.shopName })}
      </h1>
      <p className="mt-3 flex flex-wrap items-center gap-2">
        <StatusBadge status={order.status}>{text.status[order.status]}</StatusBadge>
        <Badge tone="wash">{text.payment[order.paymentStatus]}</Badge>
        <span className="text-sm text-muted">{fill(text.placedAt, { at: when(order.placedAt) })}</span>
      </p>
      {order.status === 'cancelled' && (
        <div className="mt-5 wrap-anywhere">
          <Alert>
            {text.cancelled} {order.cancelReason && fill(text.reason, { reason: order.cancelReason })}
          </Alert>
        </div>
      )}
      <div className="mt-8 grid gap-10 lg:grid-cols-[1fr_22rem] lg:items-start lg:gap-16">
        <div className="grid gap-10">
          <section aria-labelledby="tien-trinh">
            <h2 id="tien-trinh" className={heading}>
              {text.progress}
            </h2>
            <div className="mt-5">
              <Timeline label={text.progress} steps={steps} />
            </div>
          </section>
          <section aria-labelledby="mon-da-dat">
            <h2 id="mon-da-dat" className={heading}>
              {text.items}
            </h2>
            <div className="mt-5">
              <ShopOrder locale={locale} order={order} lines={order.items} />
            </div>
          </section>
          {order.status === 'delivered' && (
            <section aria-labelledby="danh-gia">
              <h2 id="danh-gia" className={heading}>
                {text.ratings}
              </h2>
              <p className="mt-3 text-muted">{text.ratingsNote}</p>
              <Said>
              <ul className="divide-y divide-line">
                {order.items.map((item) => {
                  const name = (locale === 'en' && item.titleEn) || item.title
                  const words = { ...rateWords, named: fill(text.rateNamed, { name }), done: fill(text.rateDone, { name }) }
                  return (
                    <li key={item.id} className="py-4">
                      <p className="font-serif text-base/name font-medium wrap-anywhere">{name}</p>
                      {item.review ? (
                        <div className="mt-1">
                          <Stars value={item.review.rating} label={fill(text.rated, { rating: item.review.rating })} />
                          {item.review.body && <p className="mt-1 wrap-anywhere">{item.review.body}</p>}
                          {item.review.hidden && <p className="mt-1 text-sm text-muted">{text.ratingHidden}</p>}
                        </div>
                      ) : (
                        <RateItem act={rate} item={item.id} name={name} longestReview={longestReview} text={words} stars={stars} said={{ ...refused, ...text.rateSaid }} />
                      )}
                    </li>
                  )
                })}
              </ul>
              </Said>
            </section>
          )}
        </div>
        <section aria-labelledby="giao-den" className="border-y border-ink py-5 lg:sticky lg:top-6">
          <h2 id="giao-den" className="font-serif text-xl/name font-semibold">
            {checkout.shipTo}
          </h2>
          <p className="mt-3 font-semibold">{order.recipient}</p>
          <p>{order.phone}</p>
          <p>
            {order.addressLine}, {order.province}
          </p>
          <p className="mt-4 border-t border-line pt-3">{fill(paid, { amount, left })}</p>
          {order.cancellable ? (
            <CancelOrder act={cancel} id={order.id} text={{ cancel: open, title: fill(text.cancelTitle, { shop: order.shopName }), note, confirm, keep, close, cancelling }} said={{ ...refused, ...text.said }} />
          ) : (
            order.status !== 'cancelled' && <p className="mt-3 text-sm text-muted">{text.tooLate}</p>
          )}
          <p className="mt-2">
            <ButtonLink href={`/${locale}/orders`} variant="quiet">
              {text.back}
            </ButtonLink>
          </p>
        </section>
      </div>
    </main>
  )
}

export function OrderView({ locale, address }: Asked) {
  const text = dictionary(locale).orders
  return (
    <Suspense
      fallback={
        <main id="main" aria-busy="true" className={page}>
          <p role="status" className="sr-only">
            {text.loading}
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
      <TheVisitorsOrder locale={locale} address={address} />
    </Suspense>
  )
}
