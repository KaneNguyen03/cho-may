import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { sellerTitle } from '../../../../features/seller/Frame'
import { OrderList } from '../../../../features/seller/Orders'
import { dictionary } from '../../../../i18n/dictionaries'
import { isLocale } from '../../../../i18n/locales'

type Props = PageProps<'/[locale]/seller/orders'>

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params
  return isLocale(locale) ? { title: sellerTitle(locale, dictionary(locale).seller.ordersTitle), robots: { index: false } } : {}
}

export default async function OrderListPage({ params, searchParams }: Props) {
  const { locale } = await params
  if (!isLocale(locale)) notFound()
  return <OrderList locale={locale} address={searchParams} />
}
