import type { ReactNode } from 'react'
import { dictionary } from '../../i18n/dictionaries'
import { fill } from '../../i18n/fill'
import type { Locale } from '../../i18n/locales'
import type { Catalog, CatalogProduct } from '../../server/data'
import { Badge } from '../../ui/Badge'
import { Breadcrumbs } from '../../ui/Breadcrumbs'
import { ButtonLink } from '../../ui/Button'
import { Gallery } from '../../ui/Gallery'
import { kickerLine, page, shopWords } from '../catalog/ListingView'
import { pictured, ProductGrid, ProductPrice, reputation, titleOf } from '../catalog/ProductGrid'
import { photo } from '../home/photos'

type ProductViewProps = { catalog: Catalog; product: CatalogProduct; locale: Locale; offer?: ReactNode }
type OfferProps = { product: CatalogProduct; locale: Locale; buy?: ReactNode }

const heading = 'border-b border-ink pb-1.5 font-serif text-2xl/display font-semibold'
const perk = "before:mr-2 before:text-pine before:not-italic before:content-['✦']"

/** The price, the stock and the way to buy: the one part of a product page that a visitor's own sandbox can change. */
export function Offer({ product, locale, buy }: OfferProps) {
  const { product: text, home } = dictionary(locale)
  return (
    <>
      <div className="mt-4 flex items-start gap-3 text-2xl/[1.3]">
        <ProductPrice product={product} locale={locale} text={home} />
        {product.dealPriceVnd && <Badge className="mt-1">−{Math.round((1 - product.dealPriceVnd / product.priceVnd) * 100)}%</Badge>}
      </div>
      <p className="mt-3 font-semibold text-pine">{product.stock > 0 ? fill(text.inStock, { count: product.stock }) : text.soldOut}</p>
      {buy}
    </>
  )
}

export function ProductView({ catalog, product, locale, offer }: ProductViewProps) {
  const { catalog: listing, product: text, home } = dictionary(locale)
  const category = catalog.categories.find((each) => each.slug === product.category)
  const shop = catalog.shops.find((each) => each.slug === product.shop)
  const name = titleOf(product, locale)
  const shown = { product, locale, text: home }
  const standing = reputation(shown)
  const photos = product.photos.flatMap(({ photo: file, alt }, index) => {
    const picture = photo(file)
    return picture ? [{ ...picture, alt, label: fill(text.photo, { number: index + 1 }) }] : []
  })
  const related = catalog.products.filter((other) => other.category === product.category && other !== product && pictured(other)).slice(0, 4)
  return (
    <main id="main" className={page}>
      <Breadcrumbs
        label={listing.trail}
        trail={[
          { href: `/${locale}`, label: listing.home },
          ...(category ? [{ href: `/${locale}/c/${category.slug}`, label: locale === 'en' ? category.nameEn : category.nameVi }] : []),
          { label: name },
        ]}
      />
      <div className="mt-3 grid gap-6 lg:grid-cols-[minmax(0,540px)_1fr] lg:gap-x-16">
        <Gallery label={text.photos} photos={photos} />
        <div>
          <h1 className="font-serif text-3xl/display font-semibold tracking-[-0.01em] lg:text-4xl/display">{name}</h1>
          {standing && <p className="mt-2 flex flex-wrap gap-x-3 text-sm text-muted">{standing}</p>}
          {offer ?? <Offer product={product} locale={locale} />}
          <ul className="mt-4 flex flex-wrap gap-x-6 gap-y-1.5 border-t border-line pt-4 font-serif text-base/[1.4] font-medium italic">
            <li className={perk}>{home.freeShipping}</li>
            <li className={perk}>{home.cashOnDelivery}</li>
          </ul>
          <h2 className={`mt-8 ${heading}`}>{text.description}</h2>
          <p className="mt-3 max-w-[40em] text-lg">{(locale === 'en' && product.descriptionEn) || product.description}</p>
          {shop && (
            <section aria-labelledby="gian-hang" className="mt-8 border-y border-line py-4">
              <p className={kickerLine}>{listing.shop}</p>
              <h2 id="gian-hang" className="font-serif text-xl/name font-semibold">
                {shop.name}
              </h2>
              <p className="text-sm text-muted">{fill(listing.shipsFrom, { province: shop.province })}</p>
              <p lang={shopWords(shop, locale).lang} className="mt-2">
                {shopWords(shop, locale).text}
              </p>
              <ButtonLink href={`/${locale}/shop/${shop.slug}`} variant="quiet">
                {text.visitShop}
              </ButtonLink>
            </section>
          )}
        </div>
      </div>
      {related.length > 0 && (
        <section aria-labelledby="cung-danh-muc" className="mt-12 lg:mt-18">
          <h2 id="cung-danh-muc" className={heading}>
            {text.related}
          </h2>
          <div className="mt-6 lg:mt-9">
            <ProductGrid products={related} locale={locale} text={home} />
          </div>
        </section>
      )}
    </main>
  )
}
