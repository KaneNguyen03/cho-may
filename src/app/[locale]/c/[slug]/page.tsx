import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { ListingView } from '../../../../features/catalog/ListingView'
import { NotFound, notFoundMetadata } from '../../../../features/catalog/NotFound'
import { isLocale } from '../../../../i18n/locales'
import { templateCatalog } from '../../../../server/data'

type Props = PageProps<'/[locale]/c/[slug]'>

export async function generateStaticParams() {
  return (await templateCatalog()).categories.map(({ slug }) => ({ slug }))
}

async function asked(params: Props['params']) {
  const catalog = await templateCatalog()
  const { locale, slug } = await params
  const category = catalog.categories.find((each) => each.slug === slug)
  return { catalog, category, locale: isLocale(locale) ? locale : undefined }
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { category, locale } = await asked(params)
  if (!locale) return {}
  return category ? { title: `${locale === 'en' ? category.nameEn : category.nameVi} · Chợ Mây` } : notFoundMetadata(locale)
}

export default async function CategoryPage({ params, searchParams }: Props) {
  const { catalog, category, locale } = await asked(params)
  if (!locale) notFound()
  if (!category) return <NotFound locale={locale} />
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
