import type { MetadataRoute } from 'next'
import { siteAddress } from '../site'

export default function robots(): MetadataRoute.Robots {
  return { rules: { userAgent: '*', allow: '/', disallow: '/api/' }, sitemap: `${siteAddress}/sitemap.xml` }
}
