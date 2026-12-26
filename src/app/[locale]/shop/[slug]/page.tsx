import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { ListingView, shopWords } from '../../../../features/catalog/ListingView'
import { NotFound, notFoundMetadata } from '../../../../features/catalog/NotFound'
import { dictionary } from '../../../../i18n/dictionaries'
import { fill } from '../../../../i18n/fill'
import { isLocale } from '../../../../i18n/locales'
import { templateCatalog, templateCatalogWith } from '../../../../server/data'

type Props = PageProps<'/[locale]/shop/[slug]'>

export async function generateStaticParams() {
  return (await templateCatalog()).shops.map(({ slug }) => ({ slug }))
}

async function asked(params: Props['params']) {
  const { locale, slug } = await params
  const catalog = isLocale(locale) ? await templateCatalogWith('shops', slug) : undefined
  const shop = catalog?.shops.find((each) => each.slug === slug)
  return { locale: isLocale(locale) ? locale : undefined, found: catalog && shop ? { catalog, shop } : undefined }
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale, found } = await asked(params)
  if (!locale) return {}
  return found ? { title: `${found.shop.name} · Chợ Mây`, description: shopWords(found.shop, locale).text } : notFoundMetadata(locale)
}

export default async function ShopPage({ params, searchParams }: Props) {
  const { locale, found } = await asked(params)
  if (!locale) notFound()
  if (!found) return <NotFound locale={locale} />
  const { catalog, shop } = found
  const text = dictionary(locale).catalog
  return (
    <ListingView
      locale={locale}
      path={`/${locale}/shop/${shop.slug}`}
      title={shop.name}
      kicker={text.shop}
      note={fill(text.shipsFrom, { province: shop.province })}
      lede={shopWords(shop, locale)}
      products={catalog.products.filter((product) => product.shop === shop.slug)}
      address={searchParams}
    />
  )
}
