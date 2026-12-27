import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { sellerTitle } from '../../../../../features/seller/Frame'
import { OrderDetail } from '../../../../../features/seller/Order'
import { dictionary } from '../../../../../i18n/dictionaries'
import { isLocale } from '../../../../../i18n/locales'

type Props = PageProps<'/[locale]/seller/orders/detail'>

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params
  return isLocale(locale) ? { title: sellerTitle(locale, dictionary(locale).seller.ordersTitle), robots: { index: false } } : {}
}

export default async function OrderDetailPage({ params, searchParams }: Props) {
  const { locale } = await params
  if (!isLocale(locale)) notFound()
  return <OrderDetail locale={locale} address={searchParams} />
}
