import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { adminMetadata } from '../../../../features/admin/Frame'
import { ModerationQueue } from '../../../../features/admin/Moderation'
import { dictionary } from '../../../../i18n/dictionaries'
import { isLocale } from '../../../../i18n/locales'

type Props = PageProps<'/[locale]/admin/moderation'>

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params
  return isLocale(locale) ? adminMetadata(locale, dictionary(locale).admin.moderation.title) : {}
}

export default async function ModerationPage({ params, searchParams }: Props) {
  const { locale } = await params
  if (!isLocale(locale)) notFound()
  return <ModerationQueue locale={locale} address={searchParams} />
}
