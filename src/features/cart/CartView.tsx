import Link from 'next/link'
import { Suspense } from 'react'
import { subtotal } from '../../domain/pricing'
import { dictionary } from '../../i18n/dictionaries'
import { fill } from '../../i18n/fill'
import type { Locale } from '../../i18n/locales'
import type { CatalogProduct } from '../../server/data'
import { mostOfOne, type CartLine } from '../../server/data/cart'
import { Alert } from '../../ui/Alert'
import { Breadcrumbs } from '../../ui/Breadcrumbs'
import { ButtonLink } from '../../ui/Button'
import { EmptyState } from '../../ui/EmptyState'
import { Photo } from '../../ui/Photo'
import { Price } from '../../ui/Price'
import { Skeleton } from '../../ui/Skeleton'
import { kickerLine, page } from '../catalog/ListingView'
import { myCatalog } from '../catalog/mine'
import { pictured, ProductGrid } from '../catalog/ProductGrid'
import { photo } from '../home/photos'
import { myOrderCount } from '../orders/mine'
import { changeCart } from './actions'
import { LineControls } from './LineControls'
import { counted, myCart } from './mine'

type Shown = { locale: Locale; popular: CatalogProduct[] }

const heading = 'border-b border-ink pb-1.5 font-serif text-2xl/display font-semibold'
const link = 'tap inline-flex items-center decoration-1 underline-offset-4 hover:underline'
const orderable = (lines: CartLine[]) => lines.every((line) => line.listed && line.stock >= line.quantity)

function worth(lines: CartLine[]) {
  try {
    return subtotal(lines.flatMap((line) => (counted(line) > 0 ? [{ ...line, quantity: counted(line) }] : [])))
  } catch (error) {
    if (error instanceof RangeError) return undefined
    throw error
  }
}

const written = (locale: Locale) => (vnd: number | undefined) => vnd?.toLocaleString(locale, { style: 'currency', currency: 'VND' }) ?? '—'

function Line({ line, locale }: { line: CartLine; locale: Locale }) {
  const { cart: text, product, home, refused } = dictionary(locale)
  const name = (locale === 'en' && line.titleEn) || line.title
  const picture = photo(line.photo ?? '')
  const most = line.listed ? Math.min(mostOfOne, line.stock) : 0
  const short = line.stock < line.quantity ? fill(text.onlyLeft, { count: line.stock }) : undefined
  const note = !line.listed ? text.unlisted : line.stock < 1 ? product.soldOut : short
  const { decrease, increase, remove } = text
  const labels = { decrease, increase, remove, quantity: fill(text.quantityOf, { name }), removeNamed: fill(text.removeNamed, { name }), removed: fill(text.removed, { name }) }
  return (
    <li className="grid grid-cols-[5.5rem_1fr] gap-4 py-4 lg:grid-cols-[7rem_1fr] lg:gap-6">
      <div>{picture && <Photo photo={picture.src} srcSet={picture.srcSet} sizes="112px" alt={line.alt ?? ''} width={400} height={500} className="aspect-4/5 w-full rounded-md bg-line object-cover" />}</div>
      <div className="min-w-0">
        <h3 className="font-serif text-lg/name font-medium">
          <Link href={`/${locale}/p/${line.slug}`} className={link}>
            {name}
          </Link>
        </h3>
        <Price locale={locale} vnd={line.dealPriceVnd ?? line.priceVnd} was={line.dealPriceVnd ? { vnd: line.priceVnd, label: home.was } : undefined} />
        {note && <p className="mt-1 text-sm font-medium text-brick">{note}</p>}
        <LineControls act={changeCart} product={line.slug} quantity={line.quantity} most={most} labels={labels} refusals={refused} />
        <p className="mt-2 text-sm text-muted">
          {text.lineTotal}: <b className="font-semibold text-ink">{written(locale)(worth([line]))}</b>
        </p>
      </div>
    </li>
  )
}

function Lines({ lines, locale }: { lines: CartLine[]; locale: Locale }) {
  const { cart: text, catalog } = dictionary(locale)
  const dong = written(locale)
  const count = lines.reduce((sum, line) => sum + counted(line), 0)
  return (
    <div className="mt-6 grid gap-10 lg:grid-cols-[1fr_20rem] lg:items-start lg:gap-16">
      <div className="grid gap-10">
        {Object.entries(Object.groupBy(lines, (line) => line.shop)).map(([shop, ofTheShop = []]) => (
          <section key={shop} aria-labelledby={`gian-${shop}`}>
            <p className={kickerLine}>{catalog.shop}</p>
            <h2 id={`gian-${shop}`} className={heading}>
              <Link href={`/${locale}/shop/${shop}`} className={link}>
                {ofTheShop[0]?.shopName}
              </Link>
            </h2>
            <ul className="divide-y divide-line">
              {ofTheShop.map((line) => (
                <Line key={line.slug} line={line} locale={locale} />
              ))}
            </ul>
            <p className="flex justify-between gap-4 border-t border-line pt-3">
              {text.shopSubtotal} <b className="font-semibold">{dong(worth(ofTheShop))}</b>
            </p>
          </section>
        ))}
      </div>
      <section aria-labelledby="tom-tat" className="border-y border-ink py-5 lg:sticky lg:top-6">
        <h2 id="tom-tat" className="font-serif text-xl/name font-semibold">
          {text.summary}
        </h2>
        <p className="mt-3 flex items-baseline justify-between gap-4">
          <span>
            {text.subtotal} <span className="text-sm text-muted">({fill(count === 1 ? catalog.countedOne : catalog.counted, { count })})</span>
          </span>
          <b className="font-serif text-2xl/display font-semibold">{dong(worth(lines))}</b>
        </p>
        <p className="mt-3 text-sm text-muted">{text.note}</p>
        {orderable(lines) ? (
          <ButtonLink href={`/${locale}/checkout`} className="mt-4 w-full">
            {text.order}
          </ButtonLink>
        ) : (
          <p className="mt-4 text-sm font-medium text-brick">{text.fixFirst}</p>
        )}
        <p className="mt-2">
          <ButtonLink href={`/${locale}`} variant="quiet">
            {text.continue}
          </ButtonLink>
        </p>
      </section>
    </div>
  )
}

async function TheVisitorsCart({ locale, popular }: Shown) {
  const { cart: text, checkout, refused, search, home } = dictionary(locale)
  const { lines, refused: why } = await myCart()
  if (lines.length > 0) return <Lines lines={lines} locale={locale} />
  const placed = why === 'resting' ? 0 : await myOrderCount()
  const said = why === 'role' || why === 'resting' ? refused[why] : undefined
  const onSale = (why !== 'resting' && (await myCatalog())?.products) || popular
  return (
    <>
      {said && (
        <div className="mt-6">
          <Alert tone={why === 'resting' ? 'error' : 'info'}>{said}</Alert>
        </div>
      )}
      {why !== 'resting' && (
        <div className="mt-6">
          <EmptyState title={text.emptyTitle} action={<ButtonLink href={placed ? `/${locale}/orders` : `/${locale}`}>{placed ? checkout.toOrders : home.browse}</ButtonLink>}>
            {placed ? fill(checkout.placedBefore, { count: placed }) : text.emptyNote}
          </EmptyState>
        </div>
      )}
      <section aria-labelledby="ban-chay" className="mt-12 lg:mt-18">
        <h2 id="ban-chay" className={heading}>
          {search.popular}
        </h2>
        <div className="mt-6 lg:mt-9">
          <ProductGrid products={onSale.filter(pictured).toSorted((a, b) => b.soldCount - a.soldCount).slice(0, 4)} locale={locale} text={home} />
        </div>
      </section>
    </>
  )
}

export function CartView({ locale, popular }: Shown) {
  const { cart: text, catalog } = dictionary(locale)
  return (
    <main id="main" className={page}>
      <Breadcrumbs label={catalog.trail} trail={[{ href: `/${locale}`, label: catalog.home }, { label: text.title }]} />
      <h1 tabIndex={-1} className="mt-3 font-serif text-4xl/display font-semibold tracking-[-0.02em]">
        {text.title}
      </h1>
      <p role="status" className="sr-only" />
      <Suspense
        fallback={
          <div aria-busy="true">
            <p role="status" className="sr-only">
              {text.loading}
            </p>
            <noscript>
              <p className="mt-3 text-lg">{text.needsScript}</p>
            </noscript>
            <Skeleton className="mt-6 h-9 w-48" />
            <Skeleton className="mt-4 h-36" />
            <Skeleton className="mt-4 h-36" />
          </div>
        }
      >
        <TheVisitorsCart locale={locale} popular={popular} />
      </Suspense>
    </main>
  )
}
