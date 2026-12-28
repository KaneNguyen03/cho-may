import { readdirSync, readFileSync } from 'node:fs'
import { expect, test, vi } from 'vitest'
import nextConfig from '../next.config'
import { template } from '../seed/template.mjs'
import robots from './app/robots'
import { dictionary } from './i18n/dictionaries'
import { locales } from './i18n/locales'
import sitemap from './app/sitemap'
import { builder, card, publicPage, repositoryAddress, siteAddress } from './site'

vi.mock('next/cache', () => ({ cacheLife: () => undefined }))
vi.mock('./server/data', () => ({
  templateCatalog: async () => ({
    categories: [{ slug: 'thu-cong' }],
    shops: [{ slug: 'may-tre-la' }],
    products: [{ slug: 'non-la-co-dan-tay' }, { slug: 'luoc-go-thi-cong' }],
  }),
}))

const read = (file: string) => readFileSync(new URL(`../${file}`, import.meta.url), 'utf8')
const ofAVisitor = /\/(cart|checkout|orders|seller|admin|sign-in|register|search|api|styleguide)(\/|$|\?)/

test('the address of the site is one setting: a plain https origin, with no path and no slash at its end', () => {
  expect(siteAddress).toMatch(/^https:\/\/[a-z0-9.-]+$/)
  expect(new URL(siteAddress).origin).toBe(siteAddress)
})

test('the live link of the README, and every address of the site the architecture and security documents write, is that setting', () => {
  expect(read('README.md')).toContain(`](${siteAddress})`)
  for (const file of ['README.md', 'docs/architecture.md', 'docs/security.md']) {
    const written = read(file).match(/https:\/\/[a-z0-9.-]*(?:cho-?may|vercel\.app)[a-z0-9.-]*/g) ?? []
    expect(written.filter((each) => each !== siteAddress), file).toEqual([])
  }
})

test('only page metadata, robots.txt and the sitemap read the setting, so no link or redirect of the site waits for that name to resolve', { timeout: 60_000 }, () => {
  const folder = new URL('.', import.meta.url)
  const scripts = readdirSync(folder, { recursive: true, encoding: 'utf8' }).filter((file) => /(?<!\.test)\.tsx?$/.test(file))
  expect(scripts.filter((file) => /\bsiteAddress\b/.test(readFileSync(new URL(file, folder), 'utf8'))).toSorted()).toEqual(['app/[locale]/layout.tsx', 'app/robots.ts', 'app/sitemap.ts', 'site.ts'])
  expect(read('src/proxy.ts')).not.toMatch(/site['"]/)
  expect(read('next.config.ts')).not.toMatch(/redirects|rewrites/)
})

test('the name on the site is the name in the licence, and the links are the repository and the owner\'s own site', () => {
  expect(read('LICENSE')).toContain(`Copyright (c) 2026 ${builder.name}`)
  expect(builder.site).toBe('https://kanenguyen.com')
  expect(repositoryAddress).toBe('https://github.com/KaneNguyen03/cho-may')
})

test('robots.txt lets search engines in, keeps them off the routes that are not pages, and names the sitemap', () => {
  expect(robots()).toEqual({ rules: { userAgent: '*', allow: '/', disallow: ['/api/', '/healthz'] }, sitemap: `${siteAddress}/sitemap.xml` })
})

test('no response tells search engines to stay away any more', async () => {
  const sent = ((await nextConfig.headers?.()) ?? []).flatMap((rule) => rule.headers.map((header) => header.key.toLowerCase()))
  expect(sent).not.toContain('x-robots-tag')
  expect(sent).toContain('content-security-policy')
})

test('the sitemap lists the home page, the credits and every category, shop and product of the template, once in each language', async () => {
  const listed = (await sitemap()).map((entry) => entry.url)
  expect(listed).toEqual(
    ['', '/credits', '/c/thu-cong', '/shop/may-tre-la', '/p/non-la-co-dan-tay', '/p/luoc-go-thi-cong'].flatMap((path) => [`${siteAddress}/vi${path}`, `${siteAddress}/en${path}`]),
  )
  expect(new Set(listed).size).toBe(listed.length)
})

test('the sitemap never lists an address that belongs to one visitor, and gives each page its other language', async () => {
  for (const entry of await sitemap()) {
    expect(entry.url).not.toMatch(ofAVisitor)
    expect(entry.url).not.toContain('?')
    expect(Object.keys(entry.alternates?.languages ?? {})).toEqual(['vi', 'en'])
    expect(Object.values(entry.alternates?.languages ?? {})).toContain(entry.url)
  }
})

test.each([
  ['vi', '/p/non-la', 'vi_VN'],
  ['en', '', 'en_US'],
] as const)('a public page under /%s names its own address as the one to list, its other language, and a card for a shared link', (locale, path, ogLocale) => {
  const said = publicPage(locale, path, { title: 'Tên · Chợ Mây', description: 'Lời' })
  expect(said).toMatchObject({ title: 'Tên · Chợ Mây', description: 'Lời' })
  expect(said.alternates).toEqual({ canonical: `/${locale}${path}`, languages: { vi: `/vi${path}`, en: `/en${path}`, 'x-default': `/vi${path}` } })
  expect(said.openGraph).toMatchObject({ title: 'Tên · Chợ Mây', description: 'Lời', url: `/${locale}${path}`, siteName: 'Chợ Mây', locale: ogLocale, type: 'website' })
  expect(said.robots).toBeUndefined()
  expect(said.openGraph?.images).toEqual([{ url: '/og-cho-may.png', width: 1200, height: 630, alt: dictionary(locale).meta.card }])
})

test('the card a shared link shows is a PNG of the size its pages say, kept with the site', () => {
  const file = readFileSync(new URL(`../public${card.url}`, import.meta.url))
  expect(file.subarray(1, 4).toString('latin1')).toBe('PNG')
  expect([file.readUInt32BE(16), file.readUInt32BE(20)]).toEqual([card.width, card.height])
  expect(file.length).toBeLessThan(600_000)
})

test.each(locales)('the words of the /%s home page count the products on sale and the open shops as the template has them', (locale) => {
  const open = template.shops.filter((shop) => shop.status === 'active')
  const onSale = template.products.filter((product) => product.status === 'active' && open.some((shop) => shop.id === product.shop_id))
  expect(dictionary(locale).meta.home.description.match(/\d+/g)).toEqual([String(onSale.length), String(open.length)])
})

test('the template the sitemap is made from holds no slug that could be read as a path of its own', () => {
  for (const { slug } of [...template.categories, ...template.shops, ...template.products]) expect(slug).toMatch(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
})
