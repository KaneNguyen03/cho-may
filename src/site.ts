import type { Metadata } from 'next'
import { dictionary } from './i18n/dictionaries'
import { defaultLocale, locales, type Locale } from './i18n/locales'

/**
 * The public address of the site, written here and nowhere else in the code. Page metadata, `robots.txt` and the sitemap read it, and nothing else does:
 * no link and no redirect of the site names it, so every other address that serves the site works whether or not this name resolves yet.
 */
export const siteAddress = 'https://chomay.kanenguyen.com'

export const repositoryAddress = 'https://github.com/KaneNguyen03/cho-may'

/** Who built the site, as the licence names them, and their own site. */
export const builder = { name: 'Kane Nguyen', site: 'https://kanenguyen.com' }

/** The card a shared link shows. `e2e/launch.e2e.ts` draws it from the look in the site's own typefaces and tokens; the file is that capture. */
export const card = { url: '/og-cho-may.png', width: 1200, height: 630 }

/**
 * What a public page of the template says of itself to a search engine and to a shared link: the one address to list it under,
 * the same page in the other language, and its title and words. A page of one visitor never calls this; it says `robots: { index: false }`.
 */
export const publicPage = (locale: Locale, path: string, words: { title: string; description?: string }): Metadata => ({
  ...words,
  alternates: {
    canonical: `/${locale}${path}`,
    languages: { ...Object.fromEntries(locales.map((each) => [each, `/${each}${path}`])), 'x-default': `/${defaultLocale}${path}` },
  },
  openGraph: {
    ...words,
    url: `/${locale}${path}`,
    siteName: 'Chợ Mây',
    locale: locale === 'vi' ? 'vi_VN' : 'en_US',
    type: 'website',
    images: [{ ...card, alt: dictionary(locale).meta.card }],
  },
})
