import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { sellerTitle } from '../../../../features/seller/Frame'
import { ProductList } from '../../../../features/seller/Products'
import { dictionary } from '../../../../i18n/dictionaries'
import { isLocale } from '../../../../i18n/locales'

type Props = PageProps<'/[locale]/seller/products'>

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params
  return isLocale(locale) ? { title: sellerTitle(locale, dictionary(locale).seller.productsTitle), robots: { index: false } } : {}
}

export default async function ProductListPage({ params, searchParams }: Props) {
  const { locale } = await params
  if (!isLocale(locale)) notFound()
  return <ProductList locale={locale} address={searchParams} />
}
