import { NextRequest } from 'next/server'
import { unstable_doesMiddlewareMatch as doesProxyMatch } from 'next/experimental/testing/server'
import { expect, test } from 'vitest'
import { config, proxy } from './proxy'

const visit = (acceptLanguage?: string) =>
  proxy(new NextRequest('https://chomay.example/?ref=cv', { headers: acceptLanguage ? { 'accept-language': acceptLanguage } : {} }))

test.each([
  ['en-US,en;q=0.9', '/en'],
  ['vi-VN,vi;q=0.9,en;q=0.8', '/vi'],
  ['fr-FR,fr;q=0.9', '/vi'],
  [undefined, '/vi'],
])('a visitor who asks for %j is sent from / to %s, on the same origin and with the query kept', (acceptLanguage, path) => {
  const response = visit(acceptLanguage)
  expect(response.status).toBe(307)
  expect(response.headers.get('location')).toBe(`https://chomay.example${path}?ref=cv`)
  expect(response.headers.get('vary')).toBe('Accept-Language')
})

test.each([
  ['/', true],
  ['/vi', false],
  ['/en', false],
  ['/vi/p/non-la-co-dan-tay', false],
  ['/styleguide', false],
  ['/api/ready', false],
  ['/_next/static/media/non-la.jpg', false],
])('the proxy runs for %s: %s', (url, runs) => {
  expect(doesProxyMatch({ config, url })).toBe(runs)
})
