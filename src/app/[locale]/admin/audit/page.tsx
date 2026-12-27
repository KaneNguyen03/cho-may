import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { adminMetadata } from '../../../../features/admin/Frame'
import { AuditLog } from '../../../../features/admin/Audit'
import { dictionary } from '../../../../i18n/dictionaries'
import { isLocale } from '../../../../i18n/locales'

type Props = PageProps<'/[locale]/admin/audit'>

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params
  return isLocale(locale) ? adminMetadata(locale, dictionary(locale).admin.auditTitle) : {}
}

export default async function AuditLogPage({ params, searchParams }: Props) {
  const { locale } = await params
  if (!isLocale(locale)) notFound()
  return <AuditLog locale={locale} address={searchParams} />
}
