import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { OrdersView } from '../../../features/orders/OrdersView'
import { dictionary } from '../../../i18n/dictionaries'
import { isLocale } from '../../../i18n/locales'

type Props = PageProps<'/[locale]/orders'>

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params
  return isLocale(locale) ? { title: `${dictionary(locale).orders.title} · Chợ Mây`, robots: { index: false } } : {}
}

export default async function OrdersPage({ params, searchParams }: Props) {
  const { locale } = await params
  if (!isLocale(locale)) notFound()
  return <OrdersView locale={locale} address={searchParams} />
}
