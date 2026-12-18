import { notFound } from 'next/navigation'
import { HomeView } from '../../features/home/HomeView'
import { isLocale } from '../../i18n/locales'
import { templateHome } from '../../server/data'

export default async function HomePage({ params }: PageProps<'/[locale]'>) {
  const { locale } = await params
  if (!isLocale(locale)) notFound()
  return <HomeView home={await templateHome()} locale={locale} />
}
