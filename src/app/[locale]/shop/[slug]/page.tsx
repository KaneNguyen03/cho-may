import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { ListingView } from '../../../../features/catalog/ListingView'
import { NotFound, notFoundMetadata } from '../../../../features/catalog/NotFound'
import { dictionary } from '../../../../i18n/dictionaries'
import { fill } from '../../../../i18n/fill'
import { isLocale } from '../../../../i18n/locales'
import { templateCatalog } from '../../../../server/data'

type Props = PageProps<'/[locale]/shop/[slug]'>

export async function generateStaticParams() {
  return (await templateCatalog()).shops.map(({ slug }) => ({ slug }))
}

async function asked(params: Props['params']) {
  const catalog = await templateCatalog()
  const { locale, slug } = await params
  const shop = catalog.shops.find((each) => each.slug === slug)
  return { catalog, shop, locale: isLocale(locale) ? locale : undefined }
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { shop, locale } = await asked(params)
  if (!locale) return {}
  return shop ? { title: `${shop.name} · Chợ Mây`, description: shop.description } : notFoundMetadata(locale)
}

export default async function ShopPage({ params, searchParams }: Props) {
  const { catalog, shop, locale } = await asked(params)
  if (!locale) notFound()
  if (!shop) return <NotFound locale={locale} />
  const text = dictionary(locale).catalog
  return (
    <ListingView
      locale={locale}
      path={`/${locale}/shop/${shop.slug}`}
      title={shop.name}
      kicker={text.shop}
      note={fill(text.shipsFrom, { province: shop.province })}
      lede={shop.description}
      products={catalog.products.filter((product) => product.shop === shop.slug)}
      address={searchParams}
    />
  )
}
