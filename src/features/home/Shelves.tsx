import Link from 'next/link'
import type { HomeProduct } from '../../server/data'
import type { Dictionary } from '../../i18n/dictionaries'
import { fill } from '../../i18n/fill'
import type { Locale } from '../../i18n/locales'
import { DealCard } from '../../ui/DealCard'
import { Price } from '../../ui/Price'
import { ProductCard } from '../../ui/ProductCard'
import { Stars } from '../../ui/Stars'
import { Countdown } from './Countdown'
import type { Picture } from './photos'

export type Shown = HomeProduct & { file: Picture }
type ShelfProps = { products: Shown[]; locale: Locale; text: Dictionary['home'] }

const wrap = 'mx-auto max-w-290 px-5 lg:px-8'
const title = (product: HomeProduct, locale: Locale) => (locale === 'en' && product.titleEn) || product.title
const productHref = (product: HomeProduct, locale: Locale) => `/${locale}/p/${product.slug}`

export function Deals({ products, locale, text }: ShelfProps) {
  return (
    <section aria-labelledby="cho-chop" className="bg-pine pt-9 pb-10 text-on-pine lg:pt-14 lg:pb-16">
      <div className={wrap}>
        <header className="grid grid-cols-[1fr_auto] items-end gap-x-4 gap-y-0.5">
          <h2 id="cho-chop" className="font-serif text-3xl/display font-semibold italic lg:text-4xl/display">
            {text.deals}
          </h2>
          <p className="text-md">{text.dealsNote}</p>
          <Countdown label={text.endsIn} spoken={text.timeLeft} />
        </header>
        <ul className="-mx-5 mt-5.5 flex gap-3.5 overflow-x-auto px-5 py-1.5 [scrollbar-width:none] lg:mx-0 lg:mt-7.5 lg:grid lg:grid-cols-6 lg:gap-5 lg:overflow-visible lg:p-0">
          {products.map((product) => (
            <li key={product.slug} className="w-41 shrink-0 lg:w-auto">
              <DealCard
                href={productHref(product, locale)}
                photo={product.file.src}
                srcSet={product.file.srcSet}
                alt={product.alt}
                name={title(product, locale)}
                locale={locale}
                vnd={product.dealPriceVnd ?? product.priceVnd}
                was={{ vnd: product.priceVnd, label: text.was }}
                left={fill(text.left, { count: product.stock })}
              />
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}

export function Fresh({ products, locale, text }: ShelfProps) {
  const decimal = new Intl.NumberFormat(locale, { maximumFractionDigits: 1 })
  const compact = new Intl.NumberFormat(locale, { notation: 'compact', maximumFractionDigits: 1 })
  return (
    <section aria-labelledby="moi-ve" className="pt-10 pb-14 lg:pt-18 lg:pb-22">
      <div className={wrap}>
        <header className="flex items-baseline justify-between gap-4 border-b border-ink pb-1.5">
          <h2 id="moi-ve" className="font-serif text-3xl/display font-semibold tracking-[-0.01em] lg:text-4xl/display">
            {text.fresh}
          </h2>
          <Link href={`/${locale}/search`} className="tap inline-flex items-center text-md font-medium underline underline-offset-4">
            {text.seeAll}
          </Link>
        </header>
        <ul className="mt-6 grid grid-cols-2 gap-x-4 gap-y-7.5 sm:grid-cols-3 sm:gap-x-6 sm:gap-y-9 lg:mt-9 lg:grid-cols-4 lg:gap-x-8 lg:gap-y-13">
          {products.map((product) => {
            const rating = product.ratingCount > 0 ? decimal.format(product.ratingSum / product.ratingCount) : null
            const sold = product.soldCount > 0 ? fill(text.sold, { count: compact.format(product.soldCount) }) : null
            return (
              <li key={product.slug}>
                <ProductCard
                  href={productHref(product, locale)}
                  photo={product.file.src}
                  srcSet={product.file.srcSet}
                  alt={product.alt}
                  name={title(product, locale)}
                  place={product.province}
                  price={<Price locale={locale} vnd={product.priceVnd} />}
                >
                  {(rating || sold) && (
                    <>
                      {rating && <Stars label={fill(text.stars, { rating })}>{rating}</Stars>}
                      {sold && <span>{sold}</span>}
                    </>
                  )}
                </ProductCard>
              </li>
            )
          })}
        </ul>
      </div>
    </section>
  )
}
