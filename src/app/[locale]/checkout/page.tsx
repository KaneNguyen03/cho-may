import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { CheckoutView } from '../../../features/checkout/CheckoutView'
import { dictionary } from '../../../i18n/dictionaries'
import { isLocale } from '../../../i18n/locales'

type Props = PageProps<'/[locale]/checkout'>

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params
  return isLocale(locale) ? { title: `${dictionary(locale).checkout.title} · Chợ Mây`, robots: { index: false } } : {}
}

export default async function CheckoutPage({ params, searchParams }: Props) {
  const { locale } = await params
  if (!isLocale(locale)) notFound()
  return <CheckoutView locale={locale} address={searchParams} />
}
