import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { sellerTitle } from '../../../../features/seller/Frame'
import { ShopProfile } from '../../../../features/seller/Home'
import { dictionary } from '../../../../i18n/dictionaries'
import { isLocale } from '../../../../i18n/locales'

type Props = PageProps<'/[locale]/seller/profile'>

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params
  return isLocale(locale) ? { title: sellerTitle(locale, dictionary(locale).seller.profile), robots: { index: false } } : {}
}

export default async function ShopProfilePage({ params }: Props) {
  const { locale } = await params
  if (!isLocale(locale)) notFound()
  return <ShopProfile locale={locale} />
}
