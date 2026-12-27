import type { MetadataRoute } from 'next'
import { cacheLife } from 'next/cache'
import { locales } from '../i18n/locales'
import { templateCatalog } from '../server/data'
import { siteAddress } from '../site'

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  'use cache'
  cacheLife('max')
  const { categories, shops, products } = await templateCatalog()
  const paths = [
    '',
    '/credits',
    ...categories.map(({ slug }) => `/c/${slug}`),
    ...shops.map(({ slug }) => `/shop/${slug}`),
    ...products.map(({ slug }) => `/p/${slug}`),
  ]
  return paths.flatMap((path) =>
    locales.map((locale) => ({
      url: `${siteAddress}/${locale}${path}`,
      alternates: { languages: Object.fromEntries(locales.map((each) => [each, `${siteAddress}/${each}${path}`])) },
    })),
  )
}
