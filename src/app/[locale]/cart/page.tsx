import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { CartView } from '../../../features/cart/CartView'
import { dictionary } from '../../../i18n/dictionaries'
import { isLocale } from '../../../i18n/locales'
import { templateCatalog } from '../../../server/data'

type Props = PageProps<'/[locale]/cart'>

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params
  return isLocale(locale) ? { title: `${dictionary(locale).cart.title} · Chợ Mây`, robots: { index: false } } : {}
}

export default async function CartPage({ params }: Props) {
  const { locale } = await params
  if (!isLocale(locale)) notFound()
  return <CartView locale={locale} popular={(await templateCatalog()).products} />
}
