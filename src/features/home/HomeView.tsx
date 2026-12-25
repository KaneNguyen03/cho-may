import type { Home } from '../../server/data'
import { dictionary } from '../../i18n/dictionaries'
import type { Locale } from '../../i18n/locales'
import { CategoryChip } from '../../ui/CategoryChip'
import { Hero } from './Hero'
import { cover, photo } from './photos'
import { Deals, Fresh, type Shown } from './Shelves'

const withPhotos = (products: Home['fresh']): Shown[] =>
  products.flatMap((product) => {
    const file = photo(product.photo)
    return file ? [{ ...product, file }] : []
  })

export function HomeView({ home, locale }: { home: Home; locale: Locale }) {
  const text = dictionary(locale).home
  const deals = withPhotos(home.deals)
  const fresh = withPhotos(home.fresh)
  return (
    <>
      <nav aria-label={text.categories} className="border-b border-line">
        <ul className="mx-auto flex max-w-290 gap-1 overflow-x-auto px-5 pt-4 pb-3.5 [scrollbar-width:none] lg:justify-between lg:px-8 lg:pt-5.5 lg:pb-5">
          {home.categories.flatMap((category) => {
            const file = cover(category.slug)
            return file
              ? [
                  <li key={category.slug}>
                    <CategoryChip
                      href={`/${locale}/c/${category.slug}`}
                      photo={file.src}
                      name={locale === 'en' ? category.nameEn : category.nameVi}
                    />
                  </li>,
                ]
              : []
          })}
        </ul>
      </nav>
      <main id="main">
        <Hero locale={locale} text={text} />
        {deals.length > 0 && <Deals products={deals} locale={locale} text={text} />}
        {fresh.length > 0 && <Fresh products={fresh} locale={locale} text={text} />}
      </main>
    </>
  )
}
