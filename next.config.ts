import type { NextConfig } from 'next'

const isDev = process.env.NODE_ENV === 'development'

const contentSecurityPolicy = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ''}`,
  "style-src 'self' 'unsafe-inline'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join('; ')

const notStored = [{ key: 'Cache-Control', value: 'private, no-store' }]

const nextConfig: NextConfig = {
  agentRules: false,
  cacheComponents: true,
  partialPrefetching: true,
  experimental: { agentUpgrade: false },
  images: { unoptimized: true },
  async headers() {
    return [
      { source: '/:locale(vi|en)/:area(admin|cart|checkout|orders|register|seller|sign-in)/:path*', headers: notStored },
      { source: '/:locale(vi|en)/:path*', has: [{ type: 'cookie', key: '__Host-cm_session' }], headers: notStored },
      {
        source: '/catalog/:file*',
        headers: [{ key: 'Cache-Control', value: 'public, max-age=2592000' }],
      },
      {
        source: '/(.*)',
        headers: [
          { key: 'Content-Security-Policy', value: contentSecurityPolicy },
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'Strict-Transport-Security', value: 'max-age=63072000' },
          { key: 'X-Robots-Tag', value: 'noindex' },
        ],
      },
    ]
  },
}

export default nextConfig
