'use client'

import Link from 'next/link'
import { usePathname, useSearchParams } from 'next/navigation'
import { Suspense } from 'react'

type Switch = { locale: string; other: string; label: string }
type Target = Omit<Switch, 'locale'> & { href: string }

function To({ other, label, href }: Target) {
  return (
    <Link
      href={href}
      lang={other}
      hrefLang={other}
      className="tap inline-flex min-h-control items-center px-1 text-md font-medium underline-offset-4 hover:underline"
    >
      {label}
    </Link>
  )
}

function WithItsAddress({ href, ...target }: Target) {
  const asked = useSearchParams().toString()
  return <To {...target} href={asked ? `${href}?${asked}` : href} />
}

function SamePage({ locale, ...target }: Switch) {
  const here = usePathname()
  const rest = here === `/${locale}` || here.startsWith(`/${locale}/`) ? here.slice(locale.length + 1) : ''
  const there = { ...target, href: `/${target.other}${rest}` }
  return (
    <Suspense fallback={<To {...there} />}>
      <WithItsAddress {...there} />
    </Suspense>
  )
}

export function LanguageSwitch(props: Switch) {
  return (
    <Suspense fallback={<To other={props.other} label={props.label} href={`/${props.other}`} />}>
      <SamePage {...props} />
    </Suspense>
  )
}
