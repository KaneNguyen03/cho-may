import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { hero, licenceUrl, photos } from '../../../../seed/photos.mjs'
import { products } from '../../../../seed/products.mjs'
import { dictionary } from '../../../i18n/dictionaries'
import { fill } from '../../../i18n/fill'
import { isLocale } from '../../../i18n/locales'
import { Photo } from '../../../ui/Photo'

type Credit = { author: string; licence: string; source: string }

const link = 'underline underline-offset-2 hover:text-pine'

export async function generateMetadata({ params }: PageProps<'/[locale]/credits'>): Promise<Metadata> {
  const { locale } = await params
  return isLocale(locale) ? { title: `${dictionary(locale).credits.title} · Chợ Mây` } : {}
}

function Line({ credit, by, original }: { credit: Credit; by: string; original: string }) {
  return (
    <span className="mt-0.5 block text-sm text-muted">
      {fill(by, { author: credit.author })} ·{' '}
      <a href={licenceUrl(credit.licence)} className={link}>
        {credit.licence}
      </a>{' '}
      ·{' '}
      <a href={credit.source} className={link}>
        {original}
      </a>
    </span>
  )
}

export default async function CreditsPage({ params }: PageProps<'/[locale]/credits'>) {
  const { locale } = await params
  if (!isLocale(locale)) notFound()
  const text = dictionary(locale).credits
  const credits = new Map(photos.map((credit) => [credit.photo, credit]))
  const heading = 'border-b border-ink pb-1.5 font-serif text-2xl/display font-semibold lg:text-3xl/display'
  return (
    <main id="main" className="mx-auto max-w-290 px-5 pt-8 pb-14 lg:px-8 lg:pt-14 lg:pb-22">
      <h1 className="font-serif text-4xl/display font-semibold tracking-[-0.02em]">{text.title}</h1>
      <p className="mt-4 max-w-[40em] text-lg">{text.lede}</p>
      <h2 className={`mt-10 ${heading}`}>{text.products}</h2>
      <ul className="grid gap-x-8 sm:grid-cols-2 lg:grid-cols-3">
        {products.map((product) => {
          const credit = credits.get(product.photo)
          if (!credit) return null
          return (
            <li key={product.slug} className="grid grid-cols-[4rem_1fr] items-center gap-x-4 border-b border-line py-3">
              <Photo photo={`/catalog/${credit.photo}-400.webp`} alt="" width={64} height={64} className="size-16 rounded-md bg-line object-cover" />
              <span>
                <span className="block font-serif text-base/name font-medium">{(locale === 'en' && product.title_en) || product.title}</span>
                <Line credit={credit} by={text.by} original={text.original} />
              </span>
            </li>
          )
        })}
      </ul>
      <h2 className={`mt-10 ${heading}`}>{text.hero}</h2>
      <p className="border-b border-line py-3">
        {dictionary(locale).home.heroAlt}
        <Line credit={hero} by={text.by} original={text.original} />
      </p>
      <h2 className={`mt-10 ${heading}`}>{text.fonts}</h2>
      <p className="py-3">{text.fontsNote}</p>
    </main>
  )
}
