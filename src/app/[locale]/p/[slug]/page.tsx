import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { BuyBox } from '../../../../features/cart/Visitor'
import { NotFound, notFoundMetadata } from '../../../../features/catalog/NotFound'
import { titleOf } from '../../../../features/catalog/ProductGrid'
import { ProductView } from '../../../../features/product/ProductView'
import { isLocale } from '../../../../i18n/locales'
import { templateCatalog, templateCatalogWith } from '../../../../server/data'

type Props = PageProps<'/[locale]/p/[slug]'>

export async function generateStaticParams() {
  return (await templateCatalog()).products.map(({ slug }) => ({ slug }))
}

async function asked(params: Props['params']) {
  const { locale, slug } = await params
  const catalog = isLocale(locale) ? await templateCatalogWith('products', slug) : undefined
  const product = catalog?.products.find((each) => each.slug === slug)
  return { locale: isLocale(locale) ? locale : undefined, found: catalog && product ? { catalog, product } : undefined }
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale, found } = await asked(params)
  if (!locale) return {}
  if (!found) return notFoundMetadata(locale)
  const { product } = found
  return {
    title: `${titleOf(product, locale)} · Chợ Mây`,
    description: (locale === 'en' && product.descriptionEn) || product.description,
  }
}

export default async function ProductPage({ params }: Props) {
  const { locale, found } = await asked(params)
  if (!locale) notFound()
  if (!found) return <NotFound locale={locale} />
  const { slug, stock } = found.product
  return <ProductView {...found} locale={locale} buy={<BuyBox slug={slug} stock={stock} locale={locale} />} />
}
