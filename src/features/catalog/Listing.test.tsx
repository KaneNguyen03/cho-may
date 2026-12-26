// @vitest-environment jsdom
import { cleanup, render, screen, within } from '@testing-library/react'
import type { ComponentProps } from 'react'
import { afterEach, expect, test, vi } from 'vitest'
import { dictionary } from '../../i18n/dictionaries'
import type { Locale } from '../../i18n/locales'
import { Listing } from './Listing'
import { defaultQuery, type ListingQuery } from './listing'
import { seededCatalog } from './testing'

vi.mock('next/form', () => ({ default: (props: ComponentProps<'form'>) => <form {...props} /> }))

const ofTheShop = seededCatalog.products.filter((product) => product.shop === 'may-tre-la')
const show = (query: Partial<ListingQuery> = {}, locale: Locale = 'vi', products = ofTheShop) =>
  render(
    <Listing
      products={products}
      path={`/${locale}/shop/may-tre-la`}
      query={{ ...defaultQuery, ...query }}
      locale={locale}
      text={dictionary(locale)}
    />,
  ).container
const hrefs = (scope: ParentNode, selector = 'a') => [...scope.querySelectorAll(selector)].map((link) => link.getAttribute('href'))
const nav = (name: string) => screen.getByRole('navigation', { name })
const input = (page: ParentNode, selector: string) => page.querySelector<HTMLInputElement>(`dialog ${selector}`)

afterEach(cleanup)

test('a listing counts its products, shows eight as cards linked to their pages, and says which page it is on', () => {
  const page = show()
  expect(screen.getByText('12 sản phẩm')).toBeTruthy()
  expect(hrefs(page, 'ul.grid a')).toEqual(ofTheShop.slice(0, 8).map((product) => `/vi/p/${product.slug}`))
  expect(page.querySelectorAll('ul.grid img[src^="/catalog/"][alt]:not([alt=""])')).toHaveLength(8)
  expect(nav('Phân trang').textContent).toContain('Trang 1 / 2')
  expect(hrefs(nav('Phân trang'))).toEqual(['/vi/shop/may-tre-la?page=2'])
  cleanup()
  expect(hrefs(show({ page: 2 }), 'ul.grid a')).toEqual(ofTheShop.slice(8).map((product) => `/vi/p/${product.slug}`))
  expect(hrefs(nav('Phân trang'))).toEqual(['/vi/shop/may-tre-la'])
})

test('each sort is a tab that keeps the filters and goes back to the first page', () => {
  show({ sort: 'rating', price: '100-300', page: 2 })
  expect(hrefs(nav('Sắp xếp'))).toEqual([
    '/vi/shop/may-tre-la?price=100-300',
    '/vi/shop/may-tre-la?sort=best-selling&price=100-300',
    '/vi/shop/may-tre-la?sort=rating&price=100-300',
    '/vi/shop/may-tre-la?sort=price-asc&price=100-300',
    '/vi/shop/may-tre-la?sort=price-desc&price=100-300',
  ])
  expect(within(nav('Sắp xếp')).getByText('Đánh giá cao').getAttribute('aria-current')).toBe('page')
  expect(nav('Sắp xếp').querySelectorAll('[aria-current]')).toHaveLength(1)
})

test('the filter form shows the filters that are on, keeps the sort, and offers a way to clear them', () => {
  const page = show({ sort: 'price-asc', price: '100-300', rating: '4' })
  expect(screen.getByRole('button', { name: 'Bộ lọc (2)' })).toBeTruthy()
  expect(page.querySelector('dialog form')?.getAttribute('action')).toBe('/vi/shop/may-tre-la')
  expect(input(page, '[name=sort]')?.value).toBe('price-asc')
  expect(input(page, '[name=price]:checked')?.value).toBe('100-300')
  expect(input(page, '[name=stock]')?.checked).toBe(false)
  expect(input(page, '[name=rating]')?.checked).toBe(true)
  expect(page.querySelector('dialog')?.textContent).toMatch(/Từ 100\.000\s₫ đến dưới 300\.000\s₫.*Từ 1\.000\.000\s₫ trở lên/)
  expect(hrefs(page, 'dialog a')).toEqual(['/vi/shop/may-tre-la?sort=price-asc'])
  cleanup()
  const plain = show()
  expect(screen.getByRole('button', { name: 'Bộ lọc' })).toBeTruthy()
  expect(input(plain, '[name=price]:checked')?.value).toBe('')
  expect(input(plain, '[name=sort]')).toBeNull()
  expect(hrefs(plain, 'dialog a')).toEqual([])
})

test('a deal is priced at its deal price with the original struck through, and a rated product shows its stars', () => {
  const page = show({}, 'vi', seededCatalog.products)
  const tea = within(page.querySelector<HTMLElement>('a[href="/vi/p/hong-tra-bao-loc-200-g"]')!)
  expect(tea.getByText(/^109\.000\s₫$/)).toBeTruthy()
  expect(tea.getByText(/^150\.000\s₫$/).closest('s')?.textContent).toMatch(/^Giá gốc /)
  expect(tea.getByRole('img', { name: '5 trên 5 sao' })).toBeTruthy()
  expect(tea.getByText('Đã bán 6')).toBeTruthy()
})

test('filters that match nothing give the empty state with a way out, and no pages', () => {
  const page = show({ price: 'over-1000', rating: '4' }, 'vi', ofTheShop.filter((product) => product.ratingCount === 0))
  expect(screen.getByText('0 sản phẩm')).toBeTruthy()
  expect(screen.getByText('Không có sản phẩm nào khớp bộ lọc')).toBeTruthy()
  expect(hrefs(page, 'ul.grid a')).toEqual([])
  expect(screen.queryByRole('navigation', { name: 'Phân trang' })).toBeNull()
  expect(hrefs(page).filter((href) => href === '/vi/shop/may-tre-la')).toHaveLength(2)
})

test('a product whose photograph the library does not hold is neither counted nor drawn', () => {
  const unseen = { ...ofTheShop[0], slug: 'anh-la', photos: [{ photo: 'khong-co-trong-thu-vien', alt: 'Ảnh lạ' }] }
  const page = show({}, 'vi', [unseen, ...ofTheShop.slice(0, 8), { ...ofTheShop[1], slug: 'khong-anh', photos: [] }])
  expect(screen.getByText('8 sản phẩm')).toBeTruthy()
  expect(hrefs(page, 'ul.grid a')).toEqual(ofTheShop.slice(0, 8).map((product) => `/vi/p/${product.slug}`))
  expect(screen.queryByRole('navigation', { name: 'Phân trang' })).toBeNull()
})

test('the English listing speaks English and counts one product as one', () => {
  const page = show({}, 'en', ofTheShop.slice(0, 1))
  expect(screen.getByText('1 product')).toBeTruthy()
  expect(hrefs(page, 'ul.grid a')).toEqual([`/en/p/${ofTheShop[0].slug}`])
  expect(nav('Sort').textContent).toBe('NewestBest sellingTop ratedPrice: low to highPrice: high to low')
  expect(page.querySelector('dialog')?.textContent).toMatch(/Under ₫100,000.*₫100,000 to under ₫300,000.*4 stars and up/)
})

test('every link and button carries the 44 px tap target, and every input its label', () => {
  const page = show({ price: 'under-100' })
  const controls = [...page.querySelectorAll('a[href], button')]
  expect(controls.length).toBeGreaterThan(10)
  expect(controls.filter((control) => !control.classList.contains('tap')).map((control) => control.textContent)).toEqual([])
  const inputs = [...page.querySelectorAll<HTMLInputElement>('input:not([type=hidden])')]
  expect(inputs).toHaveLength(7)
  expect(inputs.filter((each) => !each.labels?.length || !each.closest('label')?.classList.contains('tap'))).toEqual([])
})
