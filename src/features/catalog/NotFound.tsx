import type { Metadata } from 'next'
import { dictionary } from '../../i18n/dictionaries'
import type { Locale } from '../../i18n/locales'
import { ButtonLink } from '../../ui/Button'

export const notFoundMetadata = (locale: Locale): Metadata => ({
  title: `${dictionary(locale).notFound.title} · Chợ Mây`,
  robots: { index: false },
})

export function NotFound({ locale }: { locale: Locale }) {
  const text = dictionary(locale).notFound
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
