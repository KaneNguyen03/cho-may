import { Suspense } from 'react'
import { dictionary } from '../../i18n/dictionaries'
import { fill } from '../../i18n/fill'
import type { Locale } from '../../i18n/locales'
import { getVisitor, orResting } from '../../server/auth/actor'
import type { CatalogProduct } from '../../server/data'
import { mostOfOne } from '../../server/data/cart'
import { HeaderTools } from '../../ui/Header'
import { Offer } from '../product/ProductView'
import { changeCart } from './actions'
import { AddToCart } from './AddToCart'
import { counted, myCart } from './mine'

type BuyBoxProps = { slug: string; stock: number; locale: Locale }
type OfferProps = { product: CatalogProduct; locale: Locale }

function tools(locale: Locale, name?: string, count = 0, area = 'sign-in') {
  const text = dictionary(locale).shell
  const cartSummary = count > 0 ? fill(count === 1 ? text.cartCountOne : text.cartCount, { count }) : text.cartEmpty
  return (
    <HeaderTools
      hrefs={{ account: `/${locale}/${area}`, cart: `/${locale}/cart` }}
      labels={{ account: name ?? text.account, cart: text.cart, cartSummary }}
      cartCount={count}
    />
  )
}

async function TheVisitorsTools({ locale }: { locale: Locale }) {
  const [visitor, { lines }] = await Promise.all([orResting(getVisitor), myCart()])
  const name = visitor && 'name' in visitor ? visitor.name : undefined
  const role = visitor && 'actor' in visitor ? visitor.actor?.role : undefined
  return tools(locale, name, lines.reduce((sum, line) => sum + counted(line), 0), role === 'seller' ? 'seller' : role === 'admin' ? 'admin' : 'sign-in')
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

/** A product's price, its stock and the way to buy it, as one sandbox has them, knowing how many of it the visitor's cart already holds. */
export function BuyOffer({ product, locale, held }: OfferProps & { held?: number }) {
  return <Offer product={product} locale={locale} buy={box({ slug: product.slug, stock: product.stock, locale }, held)} />
}
