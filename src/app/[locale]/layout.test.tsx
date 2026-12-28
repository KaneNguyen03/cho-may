// @vitest-environment jsdom
import { renderToStaticMarkup } from 'react-dom/server'
import { expect, test, vi } from 'vitest'
import { ccBy } from '../../features/home/photos'
import { siteAddress } from '../../site'
import LocaleLayout, { generateMetadata, generateStaticParams } from './layout'

vi.mock('../../ui/fonts', () => ({ fonts: 'fonts' }))
vi.mock('../../server/auth/actor', () => ({ getVisitor: async () => undefined, getActor: async () => undefined, orResting: (work: () => unknown) => work() }))
vi.mock('next/navigation', async (original) => ({
  ...(await original<typeof import('next/navigation')>()),
  usePathname: () => `/${asked.locale}/c/thu-cong`,
  useSearchParams: () => new URLSearchParams('sort=rating&page=2'),
}))

const asked = vi.hoisted(() => ({ locale: '' }))

async function shell(locale: string) {
  asked.locale = locale
  const layout = await LocaleLayout({ children: <main id="main" />, params: Promise.resolve({ locale }) })
  return new DOMParser().parseFromString(renderToStaticMarkup(layout), 'text/html')
}

const hrefs = (scope: ParentNode) => [...scope.querySelectorAll('a')].map((link) => link.getAttribute('href'))

test('the two languages of the site are the two addresses that are built', () => {
  expect(generateStaticParams()).toEqual([{ locale: 'vi' }, { locale: 'en' }])
})

test.each([
  ['vi', 'en', 'English', 'Bỏ qua đến nội dung chính'],
  ['en', 'vi', 'Tiếng Việt', 'Skip to main content'],
])('/%s says its language, links to the same page under /%s and skips to the main content', async (locale, other, switchLabel, skipLabel) => {
  const page = await shell(locale)
  expect(page.documentElement.lang).toBe(locale)
  const languageSwitch = page.querySelector(`header a[hreflang="${other}"]`)
  expect(languageSwitch?.getAttribute('href')).toBe(`/${other}/c/thu-cong?sort=rating&page=2`)
  expect(languageSwitch?.getAttribute('lang')).toBe(other)
  expect(languageSwitch?.textContent).toBe(switchLabel)
  expect(page.querySelector('a[href="#main"]')?.textContent).toBe(skipLabel)
  expect(hrefs(page.querySelector('header')!)).toContain(`/${locale}/cart`)
  expect(page.querySelector(`header a[href="/${locale}/cart"]`)?.getAttribute('aria-label')).toBe(locale === 'vi' ? 'Giỏ hàng, chưa có sản phẩm' : 'Cart, no items yet')
  expect(page.querySelector(`header a[href="/${locale}/sign-in"]`)?.textContent).toBe(locale === 'vi' ? 'Đăng nhập' : 'Sign in')
})

test.each([
  ['vi', ['Người mua', 'Người bán', 'Quản trị']],
  ['en', ['Buyer', 'Seller', 'Admin']],
])('the shell of /%s, which is the same for every visitor, offers the three demo roles above the header and names nobody', async (locale, roles) => {
  const page = await shell(locale)
  const bar = page.querySelector('aside')!
  expect([...bar.querySelectorAll('button')].map((button) => [button.textContent, button.getAttribute('aria-pressed')])).toEqual(roles.map((role) => [role, null]))
  expect(bar.compareDocumentPosition(page.querySelector('header')!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
})

test.each(['vi', 'en'])('the footer of /%s credits every photograph under CC BY by author, source and licence', async (locale) => {
  const footer = (await shell(locale)).querySelector('footer')!
  for (const credit of ccBy) {
    expect(footer.textContent, credit.photo).toContain(`${credit.author} (${credit.licence})`)
    expect(hrefs(footer), credit.photo).toEqual(expect.arrayContaining([credit.source, credit.licenceUrl]))
  }
})

test.each(['vi', 'en'])('the footer of /%s links to the page of photo credits', async (locale) => {
  expect(hrefs((await shell(locale)).querySelector('footer')!)).toContain(`/${locale}/credits`)
})

test.each([
  ['vi', 'Xây dựng bởi Kane Nguyen · Mã nguồn trên GitHub'],
  ['en', 'Built by Kane Nguyen · Source code on GitHub'],
])('the footer of /%s says who built the site, with a link to their own site and one to the repository', async (locale, line) => {
  const footer = (await shell(locale)).querySelector('footer')!
  expect(footer.textContent?.replace(/\s+/g, ' ')).toContain(line)
  expect(hrefs(footer)).toEqual(expect.arrayContaining(['https://kanenguyen.com', 'https://github.com/KaneNguyen03/cho-may']))
})

test.each(['vi', 'en'])('every page under /%s resolves its addresses against the one setting of the site, and the shell alone names no address to list', async (locale) => {
  const said = await generateMetadata({ params: Promise.resolve({ locale }), children: null })
  expect(String(said.metadataBase)).toBe(`${siteAddress}/`)
  expect(said.alternates).toBeUndefined()
  expect(said.robots).toBeUndefined()
})

test('an address in a language the site does not have is not found', async () => {
  await expect(shell('fr')).rejects.toMatchObject({ digest: expect.stringContaining('404') })
})
