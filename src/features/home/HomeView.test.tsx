// @vitest-environment jsdom
import { act, cleanup, render, screen, within } from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'
import type { Locale } from '../../i18n/locales'
import type { Home, HomeProduct } from '../../server/data'
import { HomeView } from './HomeView'

const product = (slug: string, changes: Partial<HomeProduct> = {}): HomeProduct => ({
  slug,
  title: `Tên ${slug}`,
  titleEn: `Name ${slug}`,
  priceVnd: 120000,
  dealPriceVnd: null,
  stock: 18,
  ratingSum: 0,
  ratingCount: 0,
  soldCount: 0,
  province: 'Lâm Đồng',
  photo: 'non-la',
  alt: `Ảnh ${slug}`,
  ...changes,
})

const home: Home = {
  categories: [
    { slug: 'thu-cong', nameVi: 'Thủ công', nameEn: 'Handicraft' },
    { slug: 'chua-co-anh', nameVi: 'Chưa có ảnh', nameEn: 'No photo yet' },
  ],
  deals: [product('dau-tay', { dealPriceVnd: 79000 })],
  fresh: [
    product('non-la'),
    product('mat-ong', { titleEn: null, ratingSum: 49, ratingCount: 10, soldCount: 3200 }),
    product('anh-la', { photo: 'khong-co-trong-thu-vien' }),
  ],
}

const show = (locale: Locale, shown = home) => render(<HomeView home={shown} locale={locale} />).container
const card = (href: string) => within(document.querySelector<HTMLElement>(`a[href="${href}"]`)!)

afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

test('the Vietnamese home page has look A’s sections, each product linked to its page', () => {
  const page = show('vi')
  expect(page.querySelector('h1')?.textContent).toBe('Chợ họp trên mây, hàng về tận ngõ')
  expect([...page.querySelectorAll('h2')].map((heading) => heading.textContent)).toEqual(['Chợ chớp', 'Mới về sạp'])
  expect(screen.getByRole('navigation', { name: 'Danh mục' }).querySelector('a')?.getAttribute('href')).toBe('/vi/c/thu-cong')
  expect(card('/vi/p/dau-tay').getByText('−34%')).toBeTruthy()
  expect(card('/vi/p/dau-tay').getByText(/^79\.000\s₫$/)).toBeTruthy()
  expect(card('/vi/p/dau-tay').getByText(/^120\.000\s₫$/).closest('s')?.textContent).toMatch(/^Giá gốc /)
  expect(card('/vi/p/dau-tay').getByText('Còn 18 suất')).toBeTruthy()
  expect(card('/vi/p/non-la').getByText('Lâm Đồng')).toBeTruthy()
})

test('each photograph is a ready-sized file of the catalogue, 400 px wide or 800 px wide', () => {
  const page = show('vi')
  const photo = page.querySelector('a[href="/vi/p/non-la"] img')
  expect(photo?.getAttribute('src')).toBe('/catalog/non-la-400.webp')
  expect(photo?.getAttribute('srcset')).toBe('/catalog/non-la-400.webp 400w, /catalog/non-la-800.webp 800w')
  expect(page.querySelector('a[href="/vi/c/thu-cong"] img')?.getAttribute('src')).toBe('/catalog/non-la-400.webp')
})

test('a rating and a sold count show only once a product has them', () => {
  show('vi')
  expect(card('/vi/p/non-la').queryByRole('img', { name: /sao/ })).toBeNull()
  expect(card('/vi/p/non-la').queryByText(/Đã bán/)).toBeNull()
  expect(card('/vi/p/mat-ong').getByRole('img', { name: '4,9 trên 5 sao' })).toBeTruthy()
  expect(card('/vi/p/mat-ong').getByText(/^Đã bán 3,2\sN$/)).toBeTruthy()
})

test('the English home page uses the English names, and the Vietnamese one where there is none', () => {
  const page = show('en')
  expect([...page.querySelectorAll('h2')].map((heading) => heading.textContent)).toEqual(['Flash deals', 'New at the stalls'])
  expect(screen.getByRole('navigation', { name: 'Categories' }).querySelector('a')?.textContent).toBe('Handicraft')
  expect(card('/en/p/non-la').getByText('Name non-la')).toBeTruthy()
  expect(card('/en/p/mat-ong').getByText('Tên mat-ong')).toBeTruthy()
  expect(card('/en/p/mat-ong').getByRole('img', { name: '4.9 out of 5 stars' })).toBeTruthy()
  expect(card('/en/p/dau-tay').getByText('18 left')).toBeTruthy()
})

test('a category without a photograph is in the row all the same, with a tile drawn from its first letter and no picture', () => {
  const made = show('vi').querySelector('a[href="/vi/c/chua-co-anh"]')
  expect(made?.textContent).toBe('CChưa có ảnh')
  expect(made?.querySelector('[aria-hidden="true"]')?.textContent).toBe('C')
  expect(made?.querySelector('img')).toBeNull()
  expect(show('en').querySelector('a[href="/en/c/chua-co-anh"] [aria-hidden="true"]')?.textContent).toBe('N')
})

test('no product is drawn without its photograph, and a shelf with no product is not drawn at all', () => {
  const page = show('vi', { ...home, deals: [] })
  expect(page.querySelector('a[href="/vi/p/anh-la"]')).toBeNull()
  expect([...page.querySelectorAll('h2')].map((heading) => heading.textContent)).toEqual(['Mới về sạp'])
  expect(page.querySelectorAll('img:not([src]), img[src=""], img:not([alt])')).toHaveLength(0)
})

test('every link carries the 44 px tap target, and only the hero photograph loads eagerly', () => {
  const page = show('vi')
  const links = [...page.querySelectorAll('a[href]')]
  expect(links.length).toBeGreaterThan(6)
  expect(links.filter((link) => !link.classList.contains('tap')).map((link) => link.getAttribute('href'))).toEqual([])
  const eager = [...page.querySelectorAll('img')].filter((image) => image.getAttribute('loading') !== 'lazy')
  expect(eager.map((image) => image.getAttribute('alt'))).toEqual(['Sạp chợ bày ớt đỏ, ớt xanh và chanh trên những chiếc đĩa và mẹt lá'])
})

test('the countdown shows the time left to midnight in Vietnam and moves every second', () => {
  vi.useFakeTimers()
  vi.setSystemTime(new Date('2026-12-18T21:45:24+07:00'))
  const page = show('vi')
  const digits = () => page.querySelector('[aria-hidden="true"].tabular-nums')?.textContent
  expect(digits()).toBe('02:14:36')
  expect(screen.getByText('2 giờ 14 phút 36 giây')).toBeTruthy()
  act(() => void vi.advanceTimersByTime(1000))
  expect(digits()).toBe('02:14:35')
  act(() => void vi.setSystemTime(new Date('2026-12-19T00:00:00+07:00')))
  act(() => void vi.advanceTimersByTime(1000))
  expect(digits()).toBe('23:59:59')
})
