import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { myHome } from '../../features/catalog/mine'
import { Visitors } from '../../features/catalog/Visitors'
import { HomeView } from '../../features/home/HomeView'
import { dictionary } from '../../i18n/dictionaries'
import { isLocale } from '../../i18n/locales'
import { templateHome, type Home } from '../../server/data'
import { publicPage } from '../../site'

export async function generateMetadata({ params }: PageProps<'/[locale]'>): Promise<Metadata> {
  const { locale } = await params
  return isLocale(locale) ? publicPage(locale, '', dictionary(locale).meta.home) : {}
}

export default async function HomePage({ params }: PageProps<'/[locale]'>) {
  const { locale } = await params
  if (!isLocale(locale)) notFound()
  const home = await templateHome()
  return <Visitors read={myHome}>{(theirs: Home | undefined) => <HomeView home={theirs ?? home} locale={locale} />}</Visitors>
}
