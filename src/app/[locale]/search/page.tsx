import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { myCatalog } from '../../../features/catalog/mine'
import { Visitors } from '../../../features/catalog/Visitors'
import { parseSearch } from '../../../features/search/search'
import { SearchView } from '../../../features/search/SearchView'
import { dictionary } from '../../../i18n/dictionaries'
import { fill } from '../../../i18n/fill'
import { isLocale } from '../../../i18n/locales'
import { templateCatalog, type Catalog } from '../../../server/data'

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
  const catalog = await templateCatalog()
  const page = (theirs: Catalog | undefined, asked?: unknown) => <SearchView locale={locale} products={(theirs ?? catalog).products} asked={asked} />
  return (
    <Visitors read={myCatalog} address={searchParams}>
      {page}
    </Visitors>
  )
}
