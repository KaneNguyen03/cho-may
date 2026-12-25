import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { ListingView } from '../../../../features/catalog/ListingView'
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
  return isLocale(locale) && shop ? { catalog, locale, shop } : undefined
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const found = await asked(params)
  return found ? { title: `${found.shop.name} · Chợ Mây`, description: found.shop.description } : {}
}

export default async function ShopPage({ params, searchParams }: Props) {
  const found = await asked(params)
  if (!found) notFound()
  const { catalog, locale, shop } = found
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
