import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { sellerTitle } from '../../../../../features/seller/Frame'
import { ProductEditor } from '../../../../../features/seller/Editor'
import { dictionary } from '../../../../../i18n/dictionaries'
import { isLocale } from '../../../../../i18n/locales'

type Props = PageProps<'/[locale]/seller/products/edit'>

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params
  return isLocale(locale) ? { title: sellerTitle(locale, dictionary(locale).seller.editTitle), robots: { index: false } } : {}
}

export default async function ProductEditorPage({ params, searchParams }: Props) {
  const { locale } = await params
  if (!isLocale(locale)) notFound()
  return <ProductEditor locale={locale} address={searchParams} />
}
