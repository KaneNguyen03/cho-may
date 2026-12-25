import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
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
  return isLocale(locale) && product ? { catalog, locale, product } : undefined
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const found = await asked(params)
  if (!found) return {}
  const { product, locale } = found
  return {
    title: `${titleOf(product, locale)} · Chợ Mây`,
    description: (locale === 'en' && product.descriptionEn) || product.description,
  }
}

export default async function ProductPage({ params }: Props) {
  const found = await asked(params)
  if (!found) notFound()
  return <ProductView {...found} />
}
