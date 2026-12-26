import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { sellerTitle } from '../../../features/seller/Frame'
import { SellerHome } from '../../../features/seller/Home'
import { isLocale } from '../../../i18n/locales'

type Props = PageProps<'/[locale]/seller'>

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params
  return isLocale(locale) ? { title: sellerTitle(locale, undefined), robots: { index: false } } : {}
}

export default async function SellerHomePage({ params }: Props) {
  const { locale } = await params
  if (!isLocale(locale)) notFound()
  return <SellerHome locale={locale} />
}
