import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { accountTitle, AccountView } from '../../../features/account/AccountView'
import { isLocale } from '../../../i18n/locales'

type Props = PageProps<'/[locale]/register'>

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params
  return isLocale(locale) ? { title: `${accountTitle(locale, true)} · Chợ Mây`, robots: { index: false } } : {}
}

export default async function RegisterPage({ params }: Props) {
  const { locale } = await params
  if (!isLocale(locale)) notFound()
  return <AccountView locale={locale} newAccount={true} />
}
