import Form from 'next/form'
import type { Dictionary } from '../../i18n/dictionaries'
import { fill } from '../../i18n/fill'
import type { Locale } from '../../i18n/locales'
import type { CatalogProduct } from '../../server/data'
import { Button, ButtonLink } from '../../ui/Button'
import { Checkbox, Radio } from '../../ui/Choice'
import { EmptyState } from '../../ui/EmptyState'
import { FilterSheet } from '../../ui/FilterSheet'
import { Pagination } from '../../ui/Pagination'
import { Tabs } from '../../ui/Tabs'
import { CurrentInView } from './CurrentInView'
import { bandNames, list, listingHref, minRating, priceBands, sorts, type ListingQuery, type PriceBand } from './listing'
import { pictured, ProductGrid } from './ProductGrid'

type ListingProps = {
  products: CatalogProduct[]
  path: string
  query: ListingQuery
  locale: Locale
  text: Dictionary
  kept?: Record<string, string>
  ownOrder?: string
}

const legend = 'pb-1 text-xs font-semibold tracking-[0.14em] text-pine uppercase'

export function Listing({ products, path, query, locale, text: { catalog: text, home }, kept, ownOrder }: ListingProps) {
  const { products: shown, total, page, pages } = list(products.filter(pictured), query)
  const at = (changes: Partial<ListingQuery>) => listingHref(path, { ...query, page: 1, ...changes }, kept)
  const dong = (vnd: number) => vnd.toLocaleString(locale, { style: 'currency', currency: 'VND' })
  const band = (name: PriceBand) => {
    const { from, below } = priceBands[name]
    if (from === 0) return fill(text.under, { below: dong(below) })
    return below === Infinity ? fill(text.over, { from: dong(from) }) : fill(text.between, { from: dong(from), below: dong(below) })
  }
  const filtersOn = [query.price, query.stock, query.rating].filter(Boolean).length
  const unfiltered = at({ price: undefined, stock: undefined, rating: undefined })
  return (
    <>
      <div className="mt-4 flex items-center justify-between gap-4">
        <p className="text-muted">{fill(total === 1 ? text.countedOne : text.counted, { count: total })}</p>
        <FilterSheet label={filtersOn > 0 ? fill(text.filtersOn, { count: filtersOn }) : text.filters} title={text.filters} close={text.close}>
          <Form key={at({})} action={path} className="grid gap-5 pt-5">
            {Object.entries(kept ?? {}).map(([name, value]) => (
              <input key={name} type="hidden" name={name} value={value} />
            ))}
            {query.sort !== 'newest' && <input type="hidden" name="sort" value={query.sort} />}
            <fieldset className="grid">
              <legend className={legend}>{text.price}</legend>
              <Radio name="price" value="" label={text.anyPrice} defaultChecked={!query.price} />
              {bandNames.map((name) => (
                <Radio key={name} name="price" value={name} label={band(name)} defaultChecked={name === query.price} />
              ))}
            </fieldset>
            <fieldset className="grid">
              <legend className={legend}>{text.only}</legend>
              <Checkbox name="stock" value="1" label={text.inStock} defaultChecked={Boolean(query.stock)} />
              <Checkbox
                name="rating"
                value={String(minRating)}
                label={fill(text.rated, { rating: minRating })}
                defaultChecked={Boolean(query.rating)}
              />
            </fieldset>
            <p className="flex flex-wrap items-center gap-x-5 gap-y-2">
              <Button type="submit">{text.apply}</Button>
              {filtersOn > 0 && (
                <ButtonLink href={unfiltered} variant="quiet">
                  {text.clear}
                </ButtonLink>
              )}
            </p>
          </Form>
        </FilterSheet>
      </div>
      <div className="mt-2">
        <CurrentInView>
          <Tabs label={text.sort} tabs={sorts.map((sort) => ({ href: at({ sort }), label: (sort === 'newest' && ownOrder) || text.sorts[sort], current: sort === query.sort }))} />
        </CurrentInView>
      </div>
      <div className="mt-6 lg:mt-9">
        {shown.length > 0 ? (
          <ProductGrid products={shown} locale={locale} text={home} />
        ) : (
          <EmptyState title={text.emptyTitle} action={filtersOn > 0 && <ButtonLink href={unfiltered}>{text.clear}</ButtonLink>}>
            {text.emptyNote}
          </EmptyState>
        )}
      </div>
      {pages > 1 && (
        <div className="mt-10">
          <Pagination
            page={page}
            pages={pages}
            href={(to) => at({ page: to })}
            labels={{ nav: text.pages, previous: text.previous, next: text.next, status: fill(text.page, { page, pages }) }}
          />
        </div>
      )}
    </>
  )
}
