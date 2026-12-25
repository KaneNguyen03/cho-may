'use client'

import { useParams } from 'next/navigation'
import type { Dictionary } from '../../i18n/dictionaries'
import { defaultLocale, isLocale, type Locale } from '../../i18n/locales'
import { ButtonLink } from '../../ui/Button'

export function NotFound({ texts }: { texts: Record<Locale, Dictionary['notFound']> }) {
  const asked = useParams<{ locale?: string }>()?.locale ?? ''
  const locale = isLocale(asked) ? asked : defaultLocale
  const text = texts[locale]
  return (
    <main id="main" className="mx-auto max-w-290 px-5 py-14 lg:px-8 lg:py-22">
      <p className="flex items-center gap-2.5 text-xs font-semibold tracking-[0.14em] text-pine uppercase before:h-px before:w-7 before:bg-current">
        404
      </p>
      <h1 className="mt-3.5 font-serif text-4xl/display font-semibold tracking-[-0.02em]">{text.title}</h1>
      <p className="mt-4 max-w-[34em] text-lg">{text.note}</p>
      <p className="mt-6">
        <ButtonLink href={`/${locale}`}>{text.home}</ButtonLink>
      </p>
    </main>
  )
}
