import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { adminMetadata } from '../../../../features/admin/Frame'
import { CategoryList } from '../../../../features/admin/Categories'
import { dictionary } from '../../../../i18n/dictionaries'
import { isLocale } from '../../../../i18n/locales'

type Props = PageProps<'/[locale]/admin/categories'>

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params
  return isLocale(locale) ? adminMetadata(locale, dictionary(locale).admin.categories.title) : {}
}

export default async function CategoryListPage({ params }: Props) {
  const { locale } = await params
  if (!isLocale(locale)) notFound()
  return <CategoryList locale={locale} />
}
