import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { ListingView } from '../../../../features/catalog/ListingView'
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
  if (!isLocale(locale) || !category) return undefined
  return { catalog, locale, category, name: locale === 'en' ? category.nameEn : category.nameVi }
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const found = await asked(params)
  return found ? { title: `${found.name} · Chợ Mây` } : {}
}

export default async function CategoryPage({ params, searchParams }: Props) {
  const found = await asked(params)
  if (!found) notFound()
  const { catalog, locale, category, name } = found
  return (
    <ListingView
      locale={locale}
      path={`/${locale}/c/${category.slug}`}
      title={name}
      products={catalog.products.filter((product) => product.category === category.slug)}
      address={searchParams}
    />
  )
}
