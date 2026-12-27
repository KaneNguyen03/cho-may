import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { ListingView } from '../../../../features/catalog/ListingView'
import { myCatalog } from '../../../../features/catalog/mine'
import { NotFound, notFoundMetadata } from '../../../../features/catalog/NotFound'
import { TabTitle } from '../../../../features/catalog/TabTitle'
import { Visitors } from '../../../../features/catalog/Visitors'
import { isLocale } from '../../../../i18n/locales'
import { templateCatalog, templateCatalogWith, type Catalog } from '../../../../server/data'

type Props = PageProps<'/[locale]/c/[slug]'>

export async function generateStaticParams() {
  return (await templateCatalog()).categories.map(({ slug }) => ({ slug }))
}

async function asked(params: Props['params']) {
  const { locale, slug } = await params
  const catalog = isLocale(locale) ? await templateCatalogWith('categories', slug) : undefined
  return { locale: isLocale(locale) ? locale : undefined, slug, catalog }
}

const categoryIn = (catalog: Catalog | undefined, slug: string) => catalog?.categories.find((each) => each.slug === slug)

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale, slug, catalog } = await asked(params)
  if (!locale) return {}
  const category = categoryIn(catalog, slug)
  return category ? { title: `${locale === 'en' ? category.nameEn : category.nameVi} · Chợ Mây` } : notFoundMetadata(locale)
}

export default async function CategoryPage({ params, searchParams }: Props) {
  const { locale, slug, catalog } = await asked(params)
  if (!locale) notFound()
  const page = (theirs: Catalog | undefined, asked?: unknown) => {
    const shown = theirs ?? catalog
    const category = categoryIn(shown, slug)
    if (!shown || !category) return <NotFound locale={locale} />
    return (
      <>
      {theirs && <TabTitle title={`${locale === 'en' ? category.nameEn : category.nameVi} · Chợ Mây`} />}
      <ListingView
        locale={locale}
        path={`/${locale}/c/${category.slug}`}
        title={locale === 'en' ? category.nameEn : category.nameVi}
        products={shown.products.filter((product) => product.category === category.slug)}
        asked={asked}
      />
      </>
    )
  }
  return (
    <Visitors read={myCatalog} address={searchParams}>
      {page}
    </Visitors>
  )
}
