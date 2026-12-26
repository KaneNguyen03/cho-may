import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { parseSearch } from '../../../features/search/search'
import { SearchView } from '../../../features/search/SearchView'
import { dictionary } from '../../../i18n/dictionaries'
import { fill } from '../../../i18n/fill'
import { isLocale } from '../../../i18n/locales'
import { templateCatalog } from '../../../server/data'

type Props = PageProps<'/[locale]/search'>

export async function generateMetadata({ params, searchParams }: Props): Promise<Metadata> {
  const { locale } = await params
  if (!isLocale(locale)) return {}
  const text = dictionary(locale).search
  const query = parseSearch(await searchParams)
  return { title: `${query ? `${fill(text.quoted, { query })} · ` : ''}${text.title} · Chợ Mây`, robots: { index: false } }
}

export default async function SearchPage({ params, searchParams }: Props) {
  const { locale } = await params
  if (!isLocale(locale)) notFound()
  return <SearchView locale={locale} products={(await templateCatalog()).products} address={searchParams} />
}
