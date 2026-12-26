import { Suspense } from 'react'
import { dictionary } from '../../i18n/dictionaries'
import { fill } from '../../i18n/fill'
import type { Locale } from '../../i18n/locales'
import { getVisitor, orResting } from '../../server/auth/actor'
import type { CatalogProduct } from '../../server/data'
import { mostOfOne } from '../../server/data/cart'
import { Alert } from '../../ui/Alert'
import { HeaderTools } from '../../ui/Header'
import { Offer } from '../product/ProductView'
import { changeCart } from './actions'
import { AddToCart } from './AddToCart'
import { counted, myCart, myOffer } from './mine'

type BuyBoxProps = { slug: string; stock: number; locale: Locale }
type OfferProps = { product: CatalogProduct; locale: Locale }

function tools(locale: Locale, name?: string, count = 0, selling = false) {
  const text = dictionary(locale).shell
  const cartSummary = count > 0 ? fill(count === 1 ? text.cartCountOne : text.cartCount, { count }) : text.cartEmpty
  return (
    <HeaderTools
      hrefs={{ account: `/${locale}/${selling ? 'seller' : 'sign-in'}`, cart: `/${locale}/cart` }}
      labels={{ account: name ?? text.account, cart: text.cart, cartSummary }}
      cartCount={count}
    />
  )
}

async function TheVisitorsTools({ locale }: { locale: Locale }) {
  const [visitor, { lines }] = await Promise.all([orResting(getVisitor), myCart()])
  const name = visitor && 'name' in visitor ? visitor.name : undefined
  const selling = visitor && 'actor' in visitor && visitor.actor?.role === 'seller'
  return tools(locale, name, lines.reduce((sum, line) => sum + counted(line), 0), selling)
}

export function VisitorTools({ locale }: { locale: Locale }) {
  return (
    <Suspense fallback={tools(locale)}>
      <TheVisitorsTools locale={locale} />
    </Suspense>
  )
}

function box({ slug, stock, locale }: BuyBoxProps, held = 0) {
  const { cart, refused } = dictionary(locale)
  const { quantity, decrease, increase, add, full, view } = cart
  return (
    <AddToCart
      act={changeCart}
      product={slug}
      most={Math.min(mostOfOne, stock)}
      held={held}
      cartHref={`/${locale}/cart`}
      text={{ quantity, decrease, increase, add, full, view, held: fill(cart.held, { count: held }) }}
      refusals={refused}
    />
  )
}

async function TheVisitorsOffer({ product, locale }: OfferProps) {
  const [theirs, { lines }] = await Promise.all([myOffer(product.slug), myCart()])
  if (theirs && !theirs.own) return <div className="mt-4"><Alert>{dictionary(locale).refused.gone}</Alert></div>
  const own = { ...product, ...theirs?.own }
  return <Offer product={own} locale={locale} buy={box({ slug: own.slug, stock: own.stock, locale }, lines.find((line) => line.slug === own.slug)?.quantity)} />
}

/** A product's price, stock and buy box: the template's at once, then the visitor's own sandbox's, which an order of theirs has changed. */
export function VisitorsOffer({ product, locale }: OfferProps) {
  return (
    <Suspense
      fallback={
        <div aria-busy="true">
          <Offer product={product} locale={locale} buy={box({ slug: product.slug, stock: product.stock, locale })} />
        </div>
      }
    >
      <TheVisitorsOffer product={product} locale={locale} />
    </Suspense>
  )
}
