import type { ComponentProps, ReactNode } from 'react'
import { renderToReadableStream } from 'react-dom/server'
import { beforeEach, expect, test, vi } from 'vitest'
import { longestQuery } from '../../../domain/text'
import { priceOf } from '../../../features/catalog/listing'
import { seededCatalog } from '../../../features/catalog/testing'
import { matching } from '../../../features/search/search'
import type { Catalog } from '../../../server/data'
import SearchPage, { generateMetadata } from './page'

vi.mock('../../../server/data', async () => {
  const { seededCatalog: catalog } = await import('../../../features/catalog/testing')
  return { templateCatalog: async () => catalog }
})
const mine = vi.hoisted(() => ({ catalog: undefined as Catalog | undefined }))
vi.mock('../../../features/catalog/mine', () => ({ myCatalog: async () => mine.catalog }))
vi.mock('next/form', () => ({ default: (props: ComponentProps<'form'>) => <form {...props} /> }))

const { products } = seededCatalog
const slugs = (rows: { slug: string }[]) => rows.map((row) => row.slug)
const at = (locale: string, search: Record<string, unknown> = {}) => ({
  params: Promise.resolve({ locale }),
  searchParams: Promise.resolve(search as Record<string, string>),
})

beforeEach(() => void (mine.catalog = undefined))

async function answer(page: Promise<ReactNode>) {
  const stream = await renderToReadableStream(await page, { progressiveChunkSize: 1_000_000 })
  await stream.allReady
  return new Response(stream).text()
}

const listed = (markup: string, locale = 'vi') => [...markup.matchAll(new RegExp(`href="/${locale}/p/([^"]+)"`, 'g'))].map(([, slug]) => slug)

test('"ca phe" finds "Cà phê", and so does "ca fe"', async () => {
  const coffee = ['ca-phe-robusta-rang-moc-500-g', 'phin-ca-phe-inox-kem-ly-thuy-tinh']
  for (const q of ['ca phe', 'Cà phê', 'ca fe']) {
    const markup = await answer(SearchPage(at('vi', { q })))
    expect(listed(markup), q).toEqual(coffee)
    expect(markup, q).toContain(`<span class="sr-only">Kết quả tìm kiếm cho </span>“${q}”</h1>`)
    expect(markup, q).toContain('<p aria-hidden="true"')
    expect(markup, q).toContain('2 sản phẩm')
  }
  const english = await answer(SearchPage(at('en', { q: 'coffee' })))
  expect(listed(english, 'en')).toEqual(coffee)
  expect(english).toContain('<span class="sr-only">Search results for </span>“coffee”</h1>')
  expect(english).toContain('Plain-roasted Robusta coffee, 500 g')
})

test('the results keep the query through every sort, filter and page, and open on the best match', async () => {
  const markup = await answer(SearchPage(at('vi', { q: 'đèn' })))
  expect(markup).toMatch(/<a [^>]*aria-current="page"[^>]*>Phù hợp nhất<\/a>/)
  expect(markup).not.toContain('Mới nhất')
  expect(markup).toContain('href="/vi/search?q=%C4%91%C3%A8n&amp;sort=price-asc"')
  expect(markup).toContain('<input type="hidden" name="q" value="đèn"/>')
  const lamps = matching(products, 'đèn')
  expect(listed(markup)).toEqual(slugs(lamps))
  const cheapFirst = await answer(SearchPage(at('vi', { q: 'đèn', sort: 'price-asc', stock: '1' })))
  expect(listed(cheapFirst)).toEqual(slugs(lamps.filter((product) => product.stock > 0).toSorted((a, b) => priceOf(a) - priceOf(b))))
  expect(listed(cheapFirst)).not.toEqual(slugs(lamps))
})

test('more than eight results are paged, and a page past the last shows the last', async () => {
  const many = matching(products, 'a')
  expect(many.length).toBeGreaterThan(8)
  expect(listed(await answer(SearchPage(at('en', { q: 'a' }))), 'en')).toEqual(slugs(many.slice(0, 8)))
  const second = await answer(SearchPage(at('en', { q: 'a', page: '2' })))
  expect(listed(second, 'en')).toEqual(slugs(many.slice(8, 16)))
  expect(second).toContain('href="/en/search?q=a"')
  expect(listed(await answer(SearchPage(at('en', { q: 'a', page: '99' }))), 'en')).toEqual(slugs(many.slice(8, 16)))
})

test('a query nothing matches says so, offers every product and shows four best sellers with their photographs', async () => {
  const markup = await answer(SearchPage(at('vi', { q: 'zzzz' })))
  expect(markup).toContain('“zzzz”</h1>')
  expect(markup).toContain('Chưa thấy món nào khớp')
  expect(markup).toContain('href="/vi/search"')
  const bestSellers = products.toSorted((a, b) => b.soldCount - a.soldCount).slice(0, 4)
  expect(listed(markup)).toEqual(slugs(bestSellers))
  expect(markup.match(/<img [^>]*src="\/catalog\/[^"]+-400\.webp"/g)).toHaveLength(4)
  expect(await answer(SearchPage(at('en', { q: 'zzzz' })))).toContain('Nothing matches yet')
})

test.each([{}, { q: '' }, { q: '   ' }, { q: ['gom', 'non'] }, { q: { $ne: '' } }, { Q: 'gom' }])(
  'the address %j carries no query and lists every product, newest first',
  async (search) => {
    const markup = await answer(SearchPage(at('vi', search)))
    expect(markup).toContain('Tất cả sản phẩm</h1>')
    expect(markup).toContain(`${products.length} sản phẩm`)
    expect(markup).toMatch(/<a [^>]*aria-current="page"[^>]*>Mới nhất<\/a>/)
    expect(listed(markup)).toEqual(slugs(products.slice(0, 8)))
  },
)

test.each([
  ['<script>alert(1)</script>', '“&lt;script&gt;alert(1)&lt;/script&gt;”</h1>'],
  ['"><img src=x onerror=alert(1)>', '“&quot;&gt;&lt;img src=x onerror=alert(1)&gt;”</h1>'],
  ["'; drop table products; --", '“&#x27;; drop table products; --”</h1>'],
  ['{count} {query}', '“{count} {query}”</h1>'],
  ['x'.repeat(5000), `“${'x'.repeat(longestQuery)}”</h1>`],
])('the hostile query %j is shown as text, cut to its longest length, and answered', async (q, shown) => {
  const markup = await answer(SearchPage(at('vi', { q, sort: '%00', page: '-1', price: ['a'] })))
  expect(markup).toContain(shown)
  expect(markup).not.toContain('<script>alert')
  expect(markup).not.toContain('<img src=x')
  expect(markup).toContain('Chưa thấy món nào khớp')
})

test('the page is titled after the query in its language, kept out of search engines, and not found in a language the site lacks', async () => {
  expect(await generateMetadata(at('vi'))).toEqual({ title: 'Tìm kiếm · Chợ Mây', robots: { index: false } })
  expect(await generateMetadata(at('en'))).toEqual({ title: 'Search · Chợ Mây', robots: { index: false } })
  expect(await generateMetadata(at('vi', { q: ' Cà   phê ' }))).toMatchObject({ title: '“Cà phê” · Tìm kiếm · Chợ Mây' })
  expect(await generateMetadata(at('en', { q: 'zzzz' }))).toMatchObject({ title: '“zzzz” · Search · Chợ Mây' })
  expect(await generateMetadata(at('vi', { q: 'x'.repeat(5000) }))).toMatchObject({ title: `“${'x'.repeat(longestQuery)}” · Tìm kiếm · Chợ Mây` })
  for (const q of [['gom', 'non'], '   ', '\u0000\u202e', { $ne: '' }])
    expect(await generateMetadata(at('vi', { q })), JSON.stringify(q)).toMatchObject({ title: 'Tìm kiếm · Chợ Mây' })
  expect(await generateMetadata(at('fr'))).toEqual({})
  await expect(SearchPage(at('fr', { q: 'gom' }))).rejects.toMatchObject({ digest: expect.stringContaining('404') })
})

test('a visitor who has a sandbox searches the titles of that sandbox: a product its seller took off sale is not found, and one only it has is', async () => {
  const coffee = ['ca-phe-robusta-rang-moc-500-g', 'phin-ca-phe-inox-kem-ly-thuy-tinh']
  const [roasted] = products.filter((product) => product.slug === coffee[0])
  mine.catalog = { ...seededCatalog, products: [{ ...roasted, slug: 'ca-phe-moka-ab12c', title: 'Cà phê Moka Cầu Đất', titleEn: null, titleFolded: 'ca phe moka cau dat' }, ...products.filter((product) => product.slug !== coffee[1])] }
  expect(listed(await answer(SearchPage(at('vi', { q: 'ca phe' })))).toSorted()).toEqual(['ca-phe-moka-ab12c', coffee[0]].toSorted())
  expect(listed(await answer(SearchPage(at('vi', { q: 'moka' }))))).toEqual(['ca-phe-moka-ab12c'])
  expect(listed(await answer(SearchPage(at('vi', { q: 'phin inox' }))))).not.toContain(coffee[1])
  mine.catalog = undefined
  expect(listed(await answer(SearchPage(at('vi', { q: 'ca phe' }))))).toEqual(coffee)
  expect(listed(await answer(SearchPage(at('vi', { q: 'moka' }))))).not.toContain('ca-phe-moka-ab12c')
})
