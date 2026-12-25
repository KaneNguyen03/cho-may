import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { NotFound, notFoundMetadata } from '../../../../features/catalog/NotFound'
import { titleOf } from '../../../../features/catalog/ProductGrid'
import { ProductView } from '../../../../features/product/ProductView'
import { isLocale } from '../../../../i18n/locales'
import { templateCatalog } from '../../../../server/data'

type Props = PageProps<'/[locale]/p/[slug]'>

export async function generateStaticParams() {
  return (await templateCatalog()).products.map(({ slug }) => ({ slug }))
}

async function asked(params: Props['params']) {
  const catalog = await templateCatalog()
  const { locale, slug } = await params
  const product = catalog.products.find((each) => each.slug === slug)
  return { catalog, product, locale: isLocale(locale) ? locale : undefined }
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { product, locale } = await asked(params)
  if (!locale) return {}
  if (!product) return notFoundMetadata(locale)
  return {
    title: `${titleOf(product, locale)} · Chợ Mây`,
    description: (locale === 'en' && product.descriptionEn) || product.description,
  }
}

export default async function ProductPage({ params }: Props) {
  const { catalog, product, locale } = await asked(params)
  if (!locale) notFound()
  if (!product) return <NotFound locale={locale} />
  return <ProductView catalog={catalog} product={product} locale={locale} />
}
