import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { ListingView, shopWords } from '../../../../features/catalog/ListingView'
import { myCatalog } from '../../../../features/catalog/mine'
import { NotFound, notFoundMetadata } from '../../../../features/catalog/NotFound'
import { Visitors } from '../../../../features/catalog/Visitors'
import { photo } from '../../../../features/home/photos'
import { dictionary } from '../../../../i18n/dictionaries'
import { fill } from '../../../../i18n/fill'
import { isLocale } from '../../../../i18n/locales'
import { templateCatalog, templateCatalogWith, type Catalog } from '../../../../server/data'

type Props = PageProps<'/[locale]/shop/[slug]'>

export async function generateStaticParams() {
  return (await templateCatalog()).shops.map(({ slug }) => ({ slug }))
}

async function asked(params: Props['params']) {
  const { locale, slug } = await params
  const catalog = isLocale(locale) ? await templateCatalogWith('shops', slug) : undefined
  return { locale: isLocale(locale) ? locale : undefined, slug, catalog }
}

const shopIn = (catalog: Catalog | undefined, slug: string) => catalog?.shops.find((each) => each.slug === slug)

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale, slug, catalog } = await asked(params)
  if (!locale) return {}
  const shop = shopIn(catalog, slug)
  return shop ? { title: `${shop.name} · Chợ Mây`, description: shopWords(shop, locale).text } : notFoundMetadata(locale)
}

export default async function ShopPage({ params, searchParams }: Props) {
  const { locale, slug, catalog } = await asked(params)
  if (!locale) notFound()
  const text = dictionary(locale).catalog
  const page = (theirs: Catalog | undefined, asked?: unknown) => {
    const shown = theirs ?? catalog
    const shop = shopIn(shown, slug)
    if (!shown || !shop) return <NotFound locale={locale} />
    return (
      <ListingView
        locale={locale}
        path={`/${locale}/shop/${shop.slug}`}
        title={shop.name}
        kicker={text.shop}
        note={fill(text.shipsFrom, { province: shop.province })}
        lede={shopWords(shop, locale)}
        picture={photo(shop.picture ?? '')}
        products={shown.products.filter((product) => product.shop === shop.slug)}
        asked={asked}
      />
    )
  }
  return (
    <Visitors read={myCatalog} address={searchParams}>
      {page}
    </Visitors>
  )
}
