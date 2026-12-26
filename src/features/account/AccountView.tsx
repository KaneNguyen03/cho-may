import Link from 'next/link'
import { dictionary } from '../../i18n/dictionaries'
import type { Locale } from '../../i18n/locales'
import { Breadcrumbs } from '../../ui/Breadcrumbs'
import { page } from '../catalog/ListingView'
import { AccountForm } from './AccountForm'
import { registerWith, signInWith } from './actions'

export const accountTitle = (locale: Locale, newAccount: boolean) =>
  newAccount ? dictionary(locale).account.registerTitle : dictionary(locale).account.signInTitle

export function AccountView({ locale, newAccount }: { locale: Locale; newAccount: boolean }) {
  const { account: text, refused, catalog } = dictionary(locale)
  const title = accountTitle(locale, newAccount)
  return (
    <main id="main" className={page}>
      <Breadcrumbs label={catalog.trail} trail={[{ href: `/${locale}`, label: catalog.home }, { label: title }]} />
      <h1 className="mt-3 font-serif text-4xl/display font-semibold tracking-[-0.02em]">{title}</h1>
      <p className="mt-3 max-w-[40em] text-lg">{newAccount ? text.registerLede : text.signInLede}</p>
      <AccountForm
        act={newAccount ? registerWith : signInWith}
        locale={locale}
        newAccount={newAccount}
        text={{ ...text, submit: newAccount ? text.registerSubmit : text.signInSubmit }}
        refusals={refused}
      />
      <p className="mt-7">
        <Link
          href={`/${locale}/${newAccount ? 'sign-in' : 'register'}`}
          className="tap inline-flex items-center font-medium underline decoration-[1.5px] underline-offset-[5px] hover:text-pine"
        >
          {newAccount ? text.toSignIn : text.toRegister}
        </Link>
      </p>
    </main>
  )
}
