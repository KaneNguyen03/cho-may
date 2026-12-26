import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { ListingView } from '../../../../features/catalog/ListingView'
import { NotFound, notFoundMetadata } from '../../../../features/catalog/NotFound'
import { isLocale } from '../../../../i18n/locales'
import { templateCatalog, templateCatalogWith } from '../../../../server/data'

type Props = PageProps<'/[locale]/c/[slug]'>

export async function generateStaticParams() {
  return (await templateCatalog()).categories.map(({ slug }) => ({ slug }))
}

async function asked(params: Props['params']) {
  const { locale, slug } = await params
  const catalog = isLocale(locale) ? await templateCatalogWith('categories', slug) : undefined
  const category = catalog?.categories.find((each) => each.slug === slug)
  return { locale: isLocale(locale) ? locale : undefined, found: catalog && category ? { catalog, category } : undefined }
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale, found } = await asked(params)
  if (!locale) return {}
  return found ? { title: `${locale === 'en' ? found.category.nameEn : found.category.nameVi} · Chợ Mây` } : notFoundMetadata(locale)
}

export default async function CategoryPage({ params, searchParams }: Props) {
  const { locale, found } = await asked(params)
  if (!locale) notFound()
  if (!found) return <NotFound locale={locale} />
  const { catalog, category } = found
  return (
    <ListingView
      locale={locale}
      path={`/${locale}/c/${category.slug}`}
      title={locale === 'en' ? category.nameEn : category.nameVi}
      products={catalog.products.filter((product) => product.category === category.slug)}
      address={searchParams}
    />
  )
}
