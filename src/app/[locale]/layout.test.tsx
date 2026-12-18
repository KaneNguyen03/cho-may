// @vitest-environment jsdom
import { renderToStaticMarkup } from 'react-dom/server'
import { expect, test, vi } from 'vitest'
import { ccBy } from '../../features/home/photos'
import LocaleLayout, { generateStaticParams } from './layout'

vi.mock('../../ui/fonts', () => ({ fonts: 'fonts' }))

async function shell(locale: string) {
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
])('/%s says its language, links to /%s and skips to the main content', async (locale, other, switchLabel, skipLabel) => {
  const page = await shell(locale)
  expect(page.documentElement.lang).toBe(locale)
  const languageSwitch = page.querySelector(`header a[hreflang="${other}"]`)
  expect(languageSwitch?.getAttribute('href')).toBe(`/${other}`)
  expect(languageSwitch?.getAttribute('lang')).toBe(other)
  expect(languageSwitch?.textContent).toBe(switchLabel)
  expect(page.querySelector('a[href="#main"]')?.textContent).toBe(skipLabel)
  expect(hrefs(page.querySelector('header')!)).toContain(`/${locale}/cart`)
})

test.each(['vi', 'en'])('the footer of /%s credits every photograph under CC BY, with the links its author asks for', async (locale) => {
  const footer = (await shell(locale)).querySelector('footer')!
  for (const credit of ccBy) {
    expect(footer.textContent, credit.photo).toContain(`${credit.author} (${credit.licence}`)
    expect(hrefs(footer), credit.photo).toEqual(expect.arrayContaining([credit.source, credit.licenceUrl]))
  }
  expect(footer.querySelector('a[href="https://www.hungryhuy.com/"]')?.textContent).toBe('www.hungryhuy.com')
  expect(hrefs(footer)).toContain('https://www.hungryhuy.com/vietnamese-coffee-recipe-cafe-sua-da-recipe/')
})

test('an address in a language the site does not have is not found', async () => {
  await expect(shell('fr')).rejects.toMatchObject({ digest: expect.stringContaining('404') })
})
