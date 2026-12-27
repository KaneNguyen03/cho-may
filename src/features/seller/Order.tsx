import { dictionary } from '../../i18n/dictionaries'
import { fill } from '../../i18n/fill'
import type { Locale } from '../../i18n/locales'
import { longestReason } from '../../server/data/orders'
import { Alert } from '../../ui/Alert'
import { Badge } from '../../ui/Badge'
import { ButtonLink } from '../../ui/Button'
import { EmptyState } from '../../ui/EmptyState'
import { StatusBadge } from '../../ui/StatusBadge'
import { Timeline } from '../../ui/Timeline'
import { ShopOrder, written } from '../checkout/Bill'
import { stepsOf } from '../orders/OrderView'
import { timeOf } from '../orders/OrdersView'
import { sendMove } from './actions'
import { heading, notSelling, SellerFrame } from './Frame'
import { only } from './Home'
import { myShopOrder } from './mine'
import { MoveOrder } from './MoveOrder'

type Asked = { locale: Locale; address: Promise<Record<string, unknown>> }

const forward = ['confirmed', 'shipping', 'delivered'] as const

async function TheShopsOrder({ locale, address }: Asked) {
  const { seller: text, orders: words, checkout, refused } = dictionary(locale)
  const allowed = await notSelling(locale)
  if ('instead' in allowed) return allowed.instead
  const found = await myShopOrder((await address).id)
  if ('refused' in found && found.refused === 'resting') return <Alert tone="error">{refused.resting}</Alert>
  const back = (
    <ButtonLink href={`/${locale}/seller/orders`} variant="quiet">
      {text.backToOrders}
    </ButtonLink>
  )
  if (!('order' in found) || !found.order) return <EmptyState title={text.orderMissingTitle} action={back}>{text.orderMissingNote}</EmptyState>
  const { order } = found
  const [dong, when] = [written(locale), timeOf(locale)]
  const amount = dong(order.totalVnd)
  const byWallet = order.paymentMethod === 'wallet'
  const money = order.paymentStatus === 'refunded' ? text.refundedToBuyer : order.status === 'cancelled' ? text.nothingToCollect : byWallet ? text.paidByWallet : order.status === 'delivered' ? text.collected : text.collect
  const next = forward.find((to) => order.moves.includes(to))
  const moveWords = {
    note: text.nextNote[order.status],
    cancel: text.cancelOrder,
    cancelTitle: fill(text.cancelOrderTitle, { recipient: order.recipient }),
    cancelNote: text.cancelOrderNote,
    reason: text.cancelReason,
    reasonHint: text.cancelReasonHint,
    confirm: text.cancelConfirm,
    keep: text.cancelKeep,
    close: text.close,
    moving: text.moving,
  }
  return (
    <>
      <h2 className="font-serif text-3xl/display font-semibold tracking-[-0.01em] wrap-anywhere">{fill(text.orderOf, { recipient: order.recipient })}</h2>
      <p className="mt-3 flex flex-wrap items-center gap-2">
        <StatusBadge status={order.status}>{words.status[order.status]}</StatusBadge>
        <Badge tone="wash">{words.payment[order.paymentStatus]}</Badge>
        <span className="text-sm text-muted">{fill(words.placedAt, { at: when(order.placedAt) })}</span>
      </p>
      {order.cancelReason && (
        <div className="mt-5 wrap-anywhere">
          <Alert>{fill(text.reasonGiven, { reason: order.cancelReason })}</Alert>
        </div>
      )}
      <div className="mt-8 grid gap-10 lg:grid-cols-[1fr_22rem] lg:items-start lg:gap-16">
        <div className="grid gap-10">
          <section aria-labelledby="tien-trinh">
            <h3 id="tien-trinh" className={heading}>
              {words.progress}
            </h3>
            <div className="mt-5">
              <Timeline label={words.progress} steps={stepsOf(order, words.step, text.cancelledBy, when)} />
            </div>
          </section>
          <section aria-labelledby="mon-da-dat">
            <h3 id="mon-da-dat" className={heading}>
              {words.items}
            </h3>
            <div className="mt-5">
              <ShopOrder locale={locale} order={order} lines={order.items} />
            </div>
          </section>
        </div>
        <div className="grid gap-6 lg:sticky lg:top-6">
          <section aria-labelledby="viec-can-lam" className="border-y border-ink py-5">
            <h3 id="viec-can-lam" className="font-serif text-xl/name font-semibold">
              {text.whatNext}
            </h3>
            <MoveOrder
              act={sendMove}
              id={order.id}
              next={next && { to: next, label: text.next[next] }}
              cancellable={order.cancellable}
              longestReason={longestReason}
              text={moveWords}
              moved={text.moved}
              said={{ ...only(text.refused, ['nobody', 'limit', 'unavailable', 'unsure']), ...text.orderRefused }}
            />
          </section>
          <section aria-labelledby="giao-den">
            <h3 id="giao-den" className="font-serif text-xl/name font-semibold">
              {checkout.shipTo}
            </h3>
            <p className="mt-3 font-semibold wrap-anywhere">{order.recipient}</p>
            <p>{order.phone}</p>
            <p className="wrap-anywhere">
              {order.addressLine}, {order.province}
            </p>
            <p className="mt-4 border-t border-line pt-3">{fill(money, { amount })}</p>
            <p className="mt-2">{back}</p>
          </section>
        </div>
      </div>
    </>
  )
}

export function OrderDetail({ locale, address }: Asked) {
  return (
    <SellerFrame locale={locale} part="orders" title={dictionary(locale).seller.ordersTitle}>
      <TheShopsOrder locale={locale} address={address} />
    </SellerFrame>
  )
}
