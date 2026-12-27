import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { adminMetadata } from '../../../../../features/admin/Frame'
import { ProductReview } from '../../../../../features/admin/Review'
import { dictionary } from '../../../../../i18n/dictionaries'
import { isLocale } from '../../../../../i18n/locales'

type Props = PageProps<'/[locale]/admin/moderation/product'>

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params
  return isLocale(locale) ? adminMetadata(locale, dictionary(locale).admin.moderation.reviewTitle) : {}
}

export default async function ProductReviewPage({ params, searchParams }: Props) {
  const { locale } = await params
  if (!isLocale(locale)) notFound()
  return <ProductReview locale={locale} address={searchParams} />
}
