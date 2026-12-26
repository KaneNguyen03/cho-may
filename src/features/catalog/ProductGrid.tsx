import type { Dictionary } from '../../i18n/dictionaries'
import { fill } from '../../i18n/fill'
import type { Locale } from '../../i18n/locales'
import type { CatalogProduct } from '../../server/data'
import { Price } from '../../ui/Price'
import { ProductCard } from '../../ui/ProductCard'
import { Stars } from '../../ui/Stars'
import { photo } from '../home/photos'

type Shown = { product: CatalogProduct; locale: Locale; text: Dictionary['home'] }

export const pictured = (product: CatalogProduct) => Boolean(photo(product.photos[0]?.photo ?? ''))
export const titleOf = (product: CatalogProduct, locale: Locale) => (locale === 'en' && product.titleEn) || product.title

export function ProductPrice({ product, locale, text }: Shown) {
  const deal = product.dealPriceVnd
  return <Price locale={locale} vnd={deal ?? product.priceVnd} was={deal ? { vnd: product.priceVnd, label: text.was } : undefined} />
}

export function reputation({ product, locale, text }: Shown) {
  const rating =
    product.ratingCount > 0
      ? new Intl.NumberFormat(locale, { maximumFractionDigits: 1 }).format(product.ratingSum / product.ratingCount)
      : null
  const sold =
    product.soldCount > 0
      ? new Intl.NumberFormat(locale, { notation: 'compact', maximumFractionDigits: 1 }).format(product.soldCount)
      : null
  if (!rating && !sold) return null
  return (
    <>
      {rating && <Stars label={fill(text.stars, { rating })}>{rating}</Stars>}
      {sold && <span>{fill(text.sold, { count: sold })}</span>}
    </>
  )
}

export function ProductGrid({ products, locale, text }: { products: CatalogProduct[]; locale: Locale; text: Dictionary['home'] }) {
  return (
    <ul className="grid grid-cols-2 gap-x-4 gap-y-7.5 sm:grid-cols-3 sm:gap-x-6 sm:gap-y-9 lg:grid-cols-4 lg:gap-x-8 lg:gap-y-13">
      {products.flatMap((product) => {
        const [first] = product.photos
        const file = first && photo(first.photo)
        if (!file) return []
        return [
          <li key={product.slug}>
            <ProductCard
              href={`/${locale}/p/${product.slug}`}
              photo={file.src}
              srcSet={file.srcSet}
              alt={first.alt}
              name={titleOf(product, locale)}
              place={product.province}
              price={<ProductPrice product={product} locale={locale} text={text} />}
            >
              {reputation({ product, locale, text })}
            </ProductCard>
          </li>,
        ]
      })}
    </ul>
  )
}
