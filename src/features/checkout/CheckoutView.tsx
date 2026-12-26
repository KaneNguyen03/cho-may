import { Suspense } from 'react'
import { dictionary } from '../../i18n/dictionaries'
import { fill } from '../../i18n/fill'
import type { Locale } from '../../i18n/locales'
import { provinces } from '../../server/data/address'
import { Alert } from '../../ui/Alert'
import { Breadcrumbs } from '../../ui/Breadcrumbs'
import { ButtonLink } from '../../ui/Button'
import { CheckoutSteps } from '../../ui/CheckoutSteps'
import { EmptyState } from '../../ui/EmptyState'
import { Skeleton } from '../../ui/Skeleton'
import { page } from '../catalog/ListingView'
import { order } from './actions'
import { ShopOrder, Totals, written } from './Bill'
import { CheckoutForm } from './CheckoutForm'
import { myCheckout } from './mine'

const heading = 'border-b border-ink pb-1.5 font-serif text-2xl/display font-semibold'

export const stepsOf = (locale: Locale) => {
  const { stepCart, stepOrder, stepDone } = dictionary(locale).checkout
  return [stepCart, stepOrder, stepDone]
}

async function TheVisitorsCheckout({ locale }: { locale: Locale }) {
  const { checkout: text, refused, cart, home } = dictionary(locale)
  const mine = await myCheckout()
  if (!('bill' in mine) || !mine.ready) {
    const bill = 'bill' in mine ? mine.bill : undefined
    const why = bill ? (('blocked' in bill ? bill.blocked : undefined) ?? ('refused' in bill ? bill.refused : undefined) ?? 'unavailable') : 'resting'
    const nothingYet = why === 'empty' || why === 'nobody'
    const said = { ...refused, ...text.said }[why]
    return (
      <div className="mt-8 grid gap-6">
        {nothingYet ? (
          <EmptyState title={cart.emptyTitle} action={<ButtonLink href={`/${locale}`}>{home.browse}</ButtonLink>}>
            {cart.emptyNote}
          </EmptyState>
        ) : (
          <Alert tone={why === 'role' ? 'info' : 'error'}>{said}</Alert>
        )}
        {!nothingYet && why !== 'resting' && (
          <p>
            <ButtonLink href={why === 'role' ? `/${locale}` : `/${locale}/cart`} variant="quiet">
              {why === 'role' ? cart.continue : text.toCart}
            </ButtonLink>
          </p>
        )}
      </div>
    )
  }
  const { bill, ...form } = mine.ready
  const count = bill.shops.reduce((units, shop) => units + shop.lines.reduce((sum, line) => sum + line.quantity, 0), 0)
  return (
    <CheckoutForm
      act={order}
      locale={locale}
      press={form.press}
      seen={form.seen}
      saved={form.address}
      provinces={provinces}
      text={{ ...text, walletNote: fill(text.walletNote, { amount: written(locale)(form.balanceVnd) }) }}
      wrong={text.wrong}
      said={{ ...refused, ...text.said }}
      totals={<Totals locale={locale} sums={bill} count={count} orders={bill.shops.length} />}
    >
      <section aria-labelledby="don-hang">
        <h2 id="don-hang" className={heading}>
          {text.yourOrder}
        </h2>
        <div className="mt-5 grid gap-8">
          {bill.shops.map((shop) => (
            <ShopOrder key={shop.shop} locale={locale} order={shop} lines={shop.lines} />
          ))}
        </div>
      </section>
    </CheckoutForm>
  )
}

export function CheckoutView({ locale }: { locale: Locale }) {
  const { checkout: text, catalog, cart } = dictionary(locale)
  const trail = [{ href: `/${locale}`, label: catalog.home }, { href: `/${locale}/cart`, label: cart.title }, { label: text.title }]
  return (
    <main id="main" className={page}>
      <Breadcrumbs label={catalog.trail} trail={trail} />
      <h1 className="mt-3 font-serif text-4xl/display font-semibold tracking-[-0.02em]">{text.title}</h1>
      <div className="mt-4">
        <CheckoutSteps label={text.steps} steps={stepsOf(locale)} current={1} />
      </div>
      <Suspense
        fallback={
          <div aria-busy="true">
            <p role="status" className="sr-only">
              {text.loading}
            </p>
            <noscript>
              <p className="mt-3 text-lg">{text.needsScript}</p>
            </noscript>
            <Skeleton className="mt-8 h-9 w-56" />
            <Skeleton className="mt-4 h-48" />
            <Skeleton className="mt-4 h-36" />
          </div>
        }
      >
        <TheVisitorsCheckout locale={locale} />
      </Suspense>
    </main>
  )
}
