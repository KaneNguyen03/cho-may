// @vitest-environment jsdom
import { renderToStaticMarkup } from 'react-dom/server'
import { expect, test } from 'vitest'
import { hero, licenceUrl, photos } from '../../../../seed/photos.mjs'
import { products } from '../../../../seed/products.mjs'
import CreditsPage from './page'

async function page(locale: string) {
  const markup = renderToStaticMarkup(await CreditsPage({ params: Promise.resolve({ locale }), searchParams: Promise.resolve({}) }))
  return new DOMParser().parseFromString(markup, 'text/html')
}

test.each([
  ['vi', 'Nguồn ảnh', 'Ảnh của'],
  ['en', 'Photo credits', 'Photo by'],
])('/%s/credits names the author, licence and source of every photograph the site serves', async (locale, title, by) => {
  const shown = await page(locale)
  expect(shown.querySelector('h1')?.textContent).toBe(title)
  const items = [...shown.querySelectorAll('main li')]
  expect(items).toHaveLength(products.length)
  for (const credit of photos) {
    const item = items.find((candidate) => candidate.querySelector('img')?.getAttribute('src') === `/catalog/${credit.photo}-400.webp`)
    expect(item?.textContent, credit.photo).toContain(`${by} ${credit.author}`)
    const links = [...(item?.querySelectorAll('a') ?? [])].map((link) => link.getAttribute('href'))
    expect(links, credit.photo).toEqual([licenceUrl(credit.licence), credit.source])
    const product = products.find((each) => each.photo === credit.photo)!
    for (const link of item?.querySelectorAll('a') ?? [])
      expect(link.textContent, credit.photo).toContain(locale === 'en' ? product.title_en : product.title)
  }
  const links = [...shown.querySelectorAll('main a')].map((link) => link.getAttribute('href'))
  expect(links).toEqual(expect.arrayContaining([hero.source, licenceUrl(hero.licence)]))
})

test('each product shows under its own name in the language of the page', async () => {
  const [first] = products
  expect((await page('vi')).querySelector('main li')?.textContent).toContain(first.title)
  expect((await page('en')).querySelector('main li')?.textContent).toContain(first.title_en)
})

test('a language the site does not have is not found', async () => {
  await expect(page('fr')).rejects.toMatchObject({ digest: expect.stringContaining('404') })
})
