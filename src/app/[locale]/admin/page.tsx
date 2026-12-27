import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { adminMetadata } from '../../../features/admin/Frame'
import { AdminHome } from '../../../features/admin/Home'
import { isLocale } from '../../../i18n/locales'

type Props = PageProps<'/[locale]/admin'>

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params
  return isLocale(locale) ? adminMetadata(locale) : {}
}

export default async function AdminHomePage({ params }: Props) {
  const { locale } = await params
  if (!isLocale(locale)) notFound()
  return <AdminHome locale={locale} />
}
