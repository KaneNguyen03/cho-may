import { readdirSync } from 'node:fs'
import { expect, test } from 'vitest'
import nextConfig from './next.config'
import { locales } from './src/i18n/locales'
import { sessionCookie } from './src/server/auth/session'

const rule = async (source: string) => ((await nextConfig.headers?.()) ?? []).find((each) => each.source === source)

test('every response tells search engines not to index it until launch', async () => {
  const everyPath = await rule('/(.*)')
  expect(everyPath?.source).toBe('/(.*)')
  expect(everyPath?.headers).toContainEqual({ key: 'X-Robots-Tag', value: 'noindex' })
})

test('catalogue photographs are kept by the browser for 30 days, since a replaced one gets a new name', async () => {
  expect((await rule('/catalog/:file*'))?.headers).toEqual([{ key: 'Cache-Control', value: 'public, max-age=2592000' }])
})

const notStored = [{ key: 'Cache-Control', value: 'private, no-store' }]
const underALanguage = `/:locale(${locales.join('|')})`

test('every response to a request that carries the session cookie, under either language, is private and not to be stored', async () => {
  const rules = ((await nextConfig.headers?.()) ?? []).filter((each) => each.has)
  expect(rules).toEqual([{ source: `${underALanguage}/:path*`, has: [{ type: 'cookie', key: sessionCookie }], headers: notStored }])
})

test('every page that belongs to one visitor is private and not to be stored whoever asks, and every folder of pages is one of those or is named here as the template\'s', async () => {
  const ofTheTemplate = ['[...rest]', 'c', 'credits', 'p', 'search', 'shop']
  const folders = readdirSync('src/app/[locale]', { withFileTypes: true }).filter((each) => each.isDirectory()).map((each) => each.name)
  const ofOneVisitor = folders.filter((folder) => !ofTheTemplate.includes(folder)).toSorted()
  expect(ofOneVisitor).toEqual(['admin', 'cart', 'checkout', 'orders', 'register', 'seller', 'sign-in'])
  expect(await rule(`${underALanguage}/:area(${ofOneVisitor.join('|')})/:path*`)).toMatchObject({ headers: notStored })
})

test('no rule gives the template\'s own pages, asked for without a session, a label of their own', async () => {
  const labelled = ((await nextConfig.headers?.()) ?? []).filter((each) => each.headers.some((header) => header.key === 'Cache-Control')).map((each) => [each.source, Boolean(each.has)])
  expect(labelled).toEqual([[`${underALanguage}/:area(admin|cart|checkout|orders|register|seller|sign-in)/:path*`, false], [`${underALanguage}/:path*`, true], ['/catalog/:file*', false]])
})
