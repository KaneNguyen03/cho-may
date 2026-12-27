import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { adminMetadata } from '../../../../features/admin/Frame'
import { VoucherList } from '../../../../features/admin/Vouchers'
import { dictionary } from '../../../../i18n/dictionaries'
import { isLocale } from '../../../../i18n/locales'

type Props = PageProps<'/[locale]/admin/vouchers'>

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params
  return isLocale(locale) ? adminMetadata(locale, dictionary(locale).admin.vouchers.title) : {}
}

export default async function VoucherListPage({ params }: Props) {
  const { locale } = await params
  if (!isLocale(locale)) notFound()
  return <VoucherList locale={locale} />
}
