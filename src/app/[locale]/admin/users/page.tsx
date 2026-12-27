import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { adminMetadata } from '../../../../features/admin/Frame'
import { UserList } from '../../../../features/admin/Users'
import { dictionary } from '../../../../i18n/dictionaries'
import { isLocale } from '../../../../i18n/locales'

type Props = PageProps<'/[locale]/admin/users'>

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params
  return isLocale(locale) ? adminMetadata(locale, dictionary(locale).admin.usersTitle) : {}
}

export default async function UserListPage({ params, searchParams }: Props) {
  const { locale } = await params
  if (!isLocale(locale)) notFound()
  return <UserList locale={locale} address={searchParams} />
}
