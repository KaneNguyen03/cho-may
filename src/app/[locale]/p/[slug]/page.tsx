import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { VisitorsOffer } from '../../../../features/cart/Visitor'
import { myCatalog } from '../../../../features/catalog/mine'
import { NotFound, notFoundMetadata } from '../../../../features/catalog/NotFound'
import { titleOf } from '../../../../features/catalog/ProductGrid'
import { Visitors } from '../../../../features/catalog/Visitors'
import { ProductView } from '../../../../features/product/ProductView'
import { isLocale } from '../../../../i18n/locales'
import { templateCatalog, templateCatalogWith, type Catalog } from '../../../../server/data'

type Props = PageProps<'/[locale]/p/[slug]'>

export async function generateStaticParams() {
  return (await templateCatalog()).products.map(({ slug }) => ({ slug }))
}

async function asked(params: Props['params']) {
  const { locale, slug } = await params
  const catalog = isLocale(locale) ? await templateCatalogWith('products', slug) : undefined
  return { locale: isLocale(locale) ? locale : undefined, slug, catalog }
}

const productIn = (catalog: Catalog | undefined, slug: string) => catalog?.products.find((each) => each.slug === slug)

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale, slug, catalog } = await asked(params)
  if (!locale) return {}
  const product = productIn(catalog, slug)
  if (!product) return notFoundMetadata(locale)
  return {
    title: `${titleOf(product, locale)} · Chợ Mây`,
    description: (locale === 'en' && product.descriptionEn) || product.description,
  }
}

export default async function ProductPage({ params }: Props) {
  const { locale, slug, catalog } = await asked(params)
  if (!locale) notFound()
  const page = (theirs: Catalog | undefined) => {
    const shown = theirs ?? catalog
    const product = productIn(shown, slug)
    if (!shown || !product) return <NotFound locale={locale} />
    return <ProductView catalog={shown} product={product} locale={locale} offer={<VisitorsOffer product={product} locale={locale} />} />
  }
  return <Visitors read={myCatalog}>{page}</Visitors>
}
