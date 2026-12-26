import { Suspense } from 'react'
import { dictionary } from '../../i18n/dictionaries'
import type { Locale } from '../../i18n/locales'
import type { Catalog, CatalogProduct } from '../../server/data'
import { Breadcrumbs } from '../../ui/Breadcrumbs'
import { Photo } from '../../ui/Photo'
import type { Picture } from '../home/photos'
import { Listing } from './Listing'
import { defaultQuery, parseQuery, type ListingQuery } from './listing'

type ListingViewProps = {
  locale: Locale
  path: string
  title: string
  kicker?: string
  note?: string
  lede?: { text: string; lang?: string }
  picture?: Picture
  products: CatalogProduct[]
  address: Promise<unknown>
}

export const page = 'mx-auto max-w-290 px-5 pt-3 pb-14 lg:px-8 lg:pt-5 lg:pb-22'
export const shopWords = (shop: Catalog['shops'][number], locale: Locale) =>
  locale === 'en' && shop.descriptionEn ? { text: shop.descriptionEn } : { text: shop.description, lang: locale === 'en' ? 'vi' : undefined }
export const kickerLine = 'text-xs font-semibold tracking-[0.14em] text-pine uppercase'

export function ListingView({ locale, path, title, kicker, note, lede, picture, products, address }: ListingViewProps) {
  const text = dictionary(locale)
  const listing = (query: ListingQuery) => <Listing products={products} path={path} query={query} locale={locale} text={text} />
  return (
    <main id="main" className={page}>
      <Breadcrumbs label={text.catalog.trail} trail={[{ href: `/${locale}`, label: text.catalog.home }, { label: title }]} />
      <div className="flex items-center gap-4">
        {picture && (
          <Photo photo={picture.src} srcSet={picture.srcSet} sizes="80px" alt="" width={400} height={400} className="mt-3 size-18 shrink-0 rounded-full border border-line bg-card object-cover p-0.75 lg:size-20" />
        )}
        <div className="min-w-0">
          {kicker && <p className={`mt-3 ${kickerLine}`}>{kicker}</p>}
          <h1 className={`font-serif text-4xl/display font-semibold tracking-[-0.02em] wrap-anywhere ${kicker ? 'mt-1' : 'mt-3'}`}>{title}</h1>
          {note && <p className="mt-1 text-sm text-muted">{note}</p>}
        </div>
      </div>
      {lede && (
        <p lang={lede.lang} className="mt-3 max-w-[40em] text-lg wrap-anywhere">
          {lede.text}
        </p>
      )}
      <Suspense fallback={listing(defaultQuery)}>{address.then((asked) => listing(parseQuery(asked)))}</Suspense>
    </main>
  )
}
