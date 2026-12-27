import { Suspense, type ReactNode } from 'react'
import { dictionary } from '../../i18n/dictionaries'
import type { Locale } from '../../i18n/locales'
import { Alert } from '../../ui/Alert'
import { Breadcrumbs } from '../../ui/Breadcrumbs'
import { ButtonLink } from '../../ui/Button'
import { EmptyState } from '../../ui/EmptyState'
import { Skeleton } from '../../ui/Skeleton'
import { Tabs } from '../../ui/Tabs'
import { CurrentInView } from '../catalog/CurrentInView'
import { kickerLine, page } from '../catalog/ListingView'
import { mySellerHome } from './mine'

type Part = 'overview' | 'profile' | 'products' | 'orders'
type FrameProps = { locale: Locale; part: Part; title?: string; children: ReactNode }
type Mine = Exclude<Awaited<ReturnType<typeof mySellerHome>>, { refused: 'resting' }>

export const heading = 'border-b border-ink pb-1.5 font-serif text-2xl/display font-semibold'
export const sellerTitle = (locale: Locale, title?: string) => `${title ? `${title} · ` : ''}${dictionary(locale).seller.title} · Chợ Mây`

/**
 * What every page of the seller area shows a visitor who is not a seller: the database resting, nobody signed in, an admin, or a buyer on a page that is not the overview.
 * Nothing when the visitor may go on; then `mine` holds who they are and the shop they own.
 */
export async function notSelling(locale: Locale, buyersToo = false): Promise<{ instead: ReactNode } | { mine: Mine }> {
  const { seller: text, refused } = dictionary(locale)
  const mine = await mySellerHome()
  if (!('counts' in mine)) return { instead: <Alert tone="error">{refused.resting}</Alert> }
  if (mine.refused === 'nobody' || !mine.role) return { instead: <EmptyState title={text.nobodyTitle}>{text.nobodyNote}</EmptyState> }
  if (mine.refused === 'role' || mine.role === 'admin') return { instead: <Alert>{text.adminNote}</Alert> }
  if (mine.role === 'seller' ? mine.shop : buyersToo) return { mine }
  const toOverview = <ButtonLink href={`/${locale}/seller`}>{text.toOverview}</ButtonLink>
  return { instead: <EmptyState title={text.nobodyTitle} action={toOverview}>{text.buyerOnly}</EmptyState> }
}

/** The frame of the seller area: where the visitor is, its parts, and the part itself, which is read for this request alone. */
export function SellerFrame({ locale, part, title, children }: FrameProps) {
  const { seller: text, catalog } = dictionary(locale)
  const at = (path = '') => `/${locale}/seller${path}`
  const trail = title ? [{ href: at(), label: text.title }, { label: title }] : [{ label: text.title }]
  const tabs = [
    { href: at(), label: text.overview, current: part === 'overview' },
    { href: at('/profile'), label: text.profile, current: part === 'profile' },
    { href: at('/products'), label: text.products, current: part === 'products' },
    { href: at('/orders'), label: text.orders, current: part === 'orders' },
  ]
  return (
    <main id="main" className={page}>
      <Breadcrumbs label={catalog.trail} trail={[{ href: `/${locale}`, label: catalog.home }, ...trail]} />
      {title && <p className={`mt-3 ${kickerLine}`}>{text.title}</p>}
      <h1 className={`font-serif text-4xl/display font-semibold tracking-[-0.02em] ${title ? 'mt-1' : 'mt-3'}`}>{title ?? text.title}</h1>
      <div className="mt-4">
        <CurrentInView>
          <Tabs label={text.sections} tabs={tabs} />
        </CurrentInView>
      </div>
      <div className="mt-6">
        <Suspense
          fallback={
            <div aria-busy="true">
              <p role="status" className="sr-only">
                {text.loading}
              </p>
              <noscript>
                <p className="text-lg">{text.needsScript}</p>
              </noscript>
              <Skeleton className="h-28" />
              <Skeleton className="mt-4 h-12" />
              <Skeleton className="mt-4 h-36" />
            </div>
          }
        >
          {children}
        </Suspense>
      </div>
    </main>
  )
}
