import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { NotFound, notFoundMetadata } from '../../../features/catalog/NotFound'
import { isLocale } from '../../../i18n/locales'

type Props = PageProps<'/[locale]/[...rest]'>

export function generateStaticParams() {
  return [{ rest: ['404'] }]
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params
  return isLocale(locale) ? notFoundMetadata(locale) : {}
}

export default async function UnknownAddress({ params }: Props) {
  const { locale } = await params
  if (!isLocale(locale)) notFound()
  return <NotFound locale={locale} />
}
