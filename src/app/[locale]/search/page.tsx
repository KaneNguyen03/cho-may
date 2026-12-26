import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { SearchView } from '../../../features/search/SearchView'
import { dictionary } from '../../../i18n/dictionaries'
import { isLocale } from '../../../i18n/locales'
import { templateCatalog } from '../../../server/data'

type Props = PageProps<'/[locale]/search'>

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params
  return isLocale(locale) ? { title: `${dictionary(locale).search.title} · Chợ Mây`, robots: { index: false } } : {}
}

export default async function SearchPage({ params, searchParams }: Props) {
  const { locale } = await params
  if (!isLocale(locale)) notFound()
  return <SearchView locale={locale} products={(await templateCatalog()).products} address={searchParams} />
}
