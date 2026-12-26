import { dictionary } from '../../i18n/dictionaries'
import { fill } from '../../i18n/fill'
import type { Locale } from '../../i18n/locales'
import type { CatalogProduct } from '../../server/data'
import { Breadcrumbs } from '../../ui/Breadcrumbs'
import { ButtonLink } from '../../ui/Button'
import { EmptyState } from '../../ui/EmptyState'
import { Skeleton } from '../../ui/Skeleton'
import { Listing } from '../catalog/Listing'
import { parseQuery } from '../catalog/listing'
import { kickerLine, page } from '../catalog/ListingView'
import { pictured, ProductGrid } from '../catalog/ProductGrid'
import { matching, parseSearch } from './search'

type Shown = { locale: Locale; products: CatalogProduct[] }

const title = 'font-serif text-4xl/display font-semibold tracking-[-0.02em] wrap-anywhere'
const heading = 'border-b border-ink pb-1.5 font-serif text-2xl/display font-semibold'

function Nothing({ locale, products }: Shown) {
  const { search: text, home } = dictionary(locale)
  const bestSellers = products.filter(pictured).toSorted((a, b) => b.soldCount - a.soldCount).slice(0, 4)
  return (
    <>
      <div className="mt-6">
        <EmptyState title={text.noneTitle} action={<ButtonLink href={`/${locale}/search`}>{text.browse}</ButtonLink>}>
          {text.noneNote}
        </EmptyState>
      </div>
      <section aria-labelledby="ban-chay" className="mt-12 lg:mt-18">
        <h2 id="ban-chay" className={heading}>
          {text.popular}
        </h2>
        <div className="mt-6 lg:mt-9">
          <ProductGrid products={bestSellers} locale={locale} text={home} />
        </div>
      </section>
    </>
  )
}

function Results({ locale, products, asked }: Shown & { asked: unknown }) {
  const text = dictionary(locale)
  const query = parseSearch(asked)
  const listing = { path: `/${locale}/search`, query: parseQuery(asked), locale, text }
  if (!query)
    return (
      <>
        <h1 className={`mt-3 ${title}`}>{text.search.all}</h1>
        <Listing {...listing} products={products} />
      </>
    )
  const found = matching(products, query).filter(pictured)
  return (
    <>
      <p aria-hidden="true" className={`mt-3 ${kickerLine}`}>
        {text.search.kicker}
      </p>
      <h1 className={`mt-1 ${title}`}>
        <span className="sr-only">{`${text.search.resultsFor} `}</span>
        {fill(text.search.quoted, { query })}
      </h1>
      {found.length > 0 ? (
        <Listing {...listing} products={found} kept={{ q: query }} ownOrder={text.search.relevance} />
      ) : (
        <Nothing locale={locale} products={products} />
      )}
    </>
  )
}

function Searching({ label, withoutScript }: { label: string; withoutScript: string }) {
  return (
    <div aria-busy="true">
      <p role="status" className="sr-only">
        {label}
      </p>
      <noscript>
        <p className="mt-3 text-lg">{withoutScript}</p>
      </noscript>
      <Skeleton className="mt-3 h-11 w-56" />
      <Skeleton className="mt-5 h-6 w-28" />
      <Skeleton className="mt-3 h-12" />
      <div className="mt-6 grid grid-cols-2 gap-x-4 gap-y-7.5 sm:grid-cols-3 sm:gap-x-6 lg:mt-9 lg:grid-cols-4 lg:gap-x-8">
        {[1, 2, 3, 4].map((card) => (
          <Skeleton key={card} className="aspect-4/5 rounded-md" />
        ))}
      </div>
    </div>
  )
}

/** The search page. Without the address's query it only says it is searching: that is the page written ahead of a visit. */
export function SearchView({ locale, products, asked }: Shown & { asked?: unknown }) {
  const text = dictionary(locale)
  return (
    <main id="main" className={page}>
      <Breadcrumbs label={text.catalog.trail} trail={[{ href: `/${locale}`, label: text.catalog.home }, { label: text.search.title }]} />
      {asked === undefined ? <Searching label={text.search.loading} withoutScript={text.search.needsScript} /> : <Results locale={locale} products={products} asked={asked} />}
    </main>
  )
}
