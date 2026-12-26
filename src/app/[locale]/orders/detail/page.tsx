import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { OrderView } from '../../../../features/orders/OrderView'
import { dictionary } from '../../../../i18n/dictionaries'
import { isLocale } from '../../../../i18n/locales'

type Props = PageProps<'/[locale]/orders/detail'>

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params
  return isLocale(locale) ? { title: `${dictionary(locale).orders.kicker} · Chợ Mây`, robots: { index: false } } : {}
}

export default async function OrderPage({ params, searchParams }: Props) {
  const { locale } = await params
  if (!isLocale(locale)) notFound()
  return <OrderView locale={locale} address={searchParams} />
}
