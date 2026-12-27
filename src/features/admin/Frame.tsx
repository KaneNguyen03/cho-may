import type { Metadata } from 'next'
import { Suspense, type ReactNode } from 'react'
import { dictionary } from '../../i18n/dictionaries'
import type { Locale } from '../../i18n/locales'
import { Breadcrumbs } from '../../ui/Breadcrumbs'
import { Photo } from '../../ui/Photo'
import { Skeleton } from '../../ui/Skeleton'
import { Tabs } from '../../ui/Tabs'
import { CurrentInView } from '../catalog/CurrentInView'
import { kickerLine, page } from '../catalog/ListingView'
import { NotFound, notFoundMetadata } from '../catalog/NotFound'
import { photo } from '../home/photos'
import { administers } from './mine'

type Part = 'overview' | 'moderation' | 'shops' | 'categories' | 'vouchers' | 'orders' | 'users' | 'audit'
type FrameProps = { locale: Locale; part: Part; title?: string; children: ReactNode }

/** The title of a page of the admin area for an admin of their own sandbox, and for anyone else the title of an address that leads nowhere. */
export async function adminMetadata(locale: Locale, title?: string): Promise<Metadata> {
  const text = dictionary(locale).admin
  return (await administers()) ? { title: `${title ? `${title} · ` : ''}${text.title} · Chợ Mây`, robots: { index: false } } : notFoundMetadata(locale)
}

/** The picture beside an account: the picture of the shop it owns, or the first letter of its name. */
export function Portrait({ picture, name }: { picture: string | null; name: string }) {
  const file = photo(picture ?? '')
  const round = 'size-14 shrink-0 rounded-full border border-line'
  if (file) return <Photo photo={file.src} srcSet={file.srcSet} sizes="56px" alt="" width={400} height={400} className={`${round} bg-card object-cover p-0.75`} />
  return (
    <span aria-hidden="true" className={`${round} grid place-items-center bg-wash font-serif text-2xl font-semibold text-pine`}>
      {Array.from(name.trim())[0]?.toLocaleUpperCase() ?? '·'}
    </span>
  )
}

async function ForAnAdmin({ locale, part, title, children }: FrameProps) {
  if (!(await administers())) return <NotFound locale={locale} />
  const { admin: text, catalog } = dictionary(locale)
  const at = (path = '') => `/${locale}/admin${path}`
  const trail = title ? [{ href: at(), label: text.title }, { label: title }] : [{ label: text.title }]
  const tabs = [
    { href: at(), label: text.overview, current: part === 'overview' },
    { href: at('/moderation'), label: text.moderation.title, current: part === 'moderation' },
    { href: at('/shops'), label: text.shops.title, current: part === 'shops' },
    { href: at('/orders'), label: text.orders.title, current: part === 'orders' },
    { href: at('/categories'), label: text.categories.title, current: part === 'categories' },
    { href: at('/vouchers'), label: text.vouchers.title, current: part === 'vouchers' },
    { href: at('/users'), label: text.users, current: part === 'users' },
    { href: at('/audit'), label: text.audit, current: part === 'audit' },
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
      <div className="mt-6">{children}</div>
    </main>
  )
}

/**
 * The frame of the admin area. Nothing of it is written ahead of a visit: what stands in says only that the page is loading, and the answer made for the request
 * is the area for an admin of their own sandbox and, for anyone else, the page of an address that leads nowhere, with no redirect and no word of the area.
 */
export function AdminFrame(props: FrameProps) {
  const text = dictionary(props.locale).admin
  return (
    <Suspense
      fallback={
        <main id="main" className={page} aria-busy="true">
          <p role="status" className="sr-only">
            {text.loading}
          </p>
          <noscript>
            <p className="text-lg">{text.needsScript}</p>
          </noscript>
          <Skeleton className="mt-3 h-11 w-2/3" />
          <Skeleton className="mt-4 h-12" />
          <Skeleton className="mt-6 h-36" />
        </main>
      }
    >
      <ForAnAdmin {...props} />
    </Suspense>
  )
}
