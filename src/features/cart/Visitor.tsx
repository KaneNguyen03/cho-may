import { Suspense } from 'react'
import { dictionary } from '../../i18n/dictionaries'
import { fill } from '../../i18n/fill'
import type { Locale } from '../../i18n/locales'
import { getVisitor, orResting } from '../../server/auth/actor'
import { mostOfOne } from '../../server/data/cart'
import { HeaderTools } from '../../ui/Header'
import { changeCart } from './actions'
import { AddToCart } from './AddToCart'
import { counted, myCart } from './mine'

type BuyBoxProps = { slug: string; stock: number; locale: Locale }

function tools(locale: Locale, name?: string, count = 0) {
  const text = dictionary(locale).shell
  const cartSummary = count > 0 ? fill(count === 1 ? text.cartCountOne : text.cartCount, { count }) : text.cartEmpty
  return (
    <HeaderTools
      hrefs={{ account: `/${locale}/sign-in`, cart: `/${locale}/cart` }}
      labels={{ account: name ?? text.account, cart: text.cart, cartSummary }}
      cartCount={count}
    />
  )
}

async function TheVisitorsTools({ locale }: { locale: Locale }) {
  const [visitor, { lines }] = await Promise.all([orResting(getVisitor), myCart()])
  const name = visitor && 'name' in visitor ? visitor.name : undefined
  return tools(locale, name, lines.reduce((sum, line) => sum + counted(line), 0))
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

async function TheVisitorsBox(props: BuyBoxProps) {
  const { lines } = await myCart()
  return box(props, lines.find((line) => line.slug === props.slug)?.quantity)
}

export function BuyBox(props: BuyBoxProps) {
  return (
    <Suspense fallback={box(props)}>
      <TheVisitorsBox {...props} />
    </Suspense>
  )
}
