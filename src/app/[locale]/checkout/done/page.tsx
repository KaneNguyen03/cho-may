import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { DoneView } from '../../../../features/checkout/DoneView'
import { dictionary } from '../../../../i18n/dictionaries'
import { isLocale } from '../../../../i18n/locales'

type Props = PageProps<'/[locale]/checkout/done'>

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params
  return isLocale(locale) ? { title: `${dictionary(locale).checkout.pageTitle} · Chợ Mây`, robots: { index: false } } : {}
}

export default async function OrderPlacedPage({ params, searchParams }: Props) {
  const { locale } = await params
  if (!isLocale(locale)) notFound()
  return <DoneView locale={locale} address={searchParams} />
}
