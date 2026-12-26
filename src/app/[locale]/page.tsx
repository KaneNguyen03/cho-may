import { notFound } from 'next/navigation'
import { myHome } from '../../features/catalog/mine'
import { Visitors } from '../../features/catalog/Visitors'
import { HomeView } from '../../features/home/HomeView'
import { isLocale } from '../../i18n/locales'
import { templateHome, type Home } from '../../server/data'

export default async function HomePage({ params }: PageProps<'/[locale]'>) {
  const { locale } = await params
  if (!isLocale(locale)) notFound()
  const page = (home: Home) => <HomeView home={home} locale={locale} />
  return <Visitors template={page(await templateHome())} read={myHome} own={page} />
}
