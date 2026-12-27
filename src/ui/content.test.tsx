// @vitest-environment jsdom
import { cleanup, render, screen, within } from '@testing-library/react'
import { afterEach, expect, test } from 'vitest'
import { Alert } from './Alert'
import { Badge } from './Badge'
import { Breadcrumbs } from './Breadcrumbs'
import { ButtonLink } from './Button'
import { CategoryChip } from './CategoryChip'
import { DealCard } from './DealCard'
import { EmptyState } from './EmptyState'
import { Footer } from './Footer'
import { Header } from './Header'
import { Photo } from './Photo'
import { Pagination } from './Pagination'
import { Price } from './Price'
import { ProductCard } from './ProductCard'
import { Skeleton } from './Skeleton'
import { Stars } from './Stars'
import { Tabs } from './Tabs'

afterEach(cleanup)

const plain = (element: Element | null) => element?.textContent?.replace(/\s/g, ' ')
const hrefOf = (name: string) => screen.queryByRole('link', { name })?.getAttribute('href')
const was = { vnd: 120000, label: 'Giá gốc' }

test('a price is written in đồng the way its language writes it, and only a deal carries its named, struck-through original', () => {
  expect(plain(render(<Price locale="vi" vnd={79000} was={was} />).container)).toBe('79.000 ₫Giá gốc 120.000 ₫')
  expect(plain(document.querySelector('s'))).toBe('Giá gốc 120.000 ₫')
  cleanup()
  expect(plain(render(<Price locale="vi" vnd={1890000} />).container)).toBe('1.890.000 ₫')
  cleanup()
  expect(plain(render(<Price locale="en" vnd={1890000} was={{ vnd: 2100000, label: 'Was' }} />).container)).toBe('₫1,890,000Was ₫2,100,000')
})

test.each([
  ['vi', 79000, 120000, '−34%', '79.000 ₫'],
  ['vi', 119000, 160000, '−26%', '119.000 ₫'],
  ['en', 45000, 60000, '−25%', '₫45,000'],
])('a deal card in %s at %i ₫ down from %i ₫ is badged %s and priced %s', (locale, vnd, original, badge, price) => {
  render(<DealCard href="/p/dau" photo="/dau.jpg" alt="Khay dâu" name="Dâu tây" locale={locale} vnd={vnd} was={{ ...was, vnd: original }} left="Còn 18 suất" />)
  const card = screen.getByRole('link')
  expect(card.getAttribute('href')).toBe('/p/dau')
  expect(within(card).getByText(badge)).toBeTruthy()
  expect(within(card).getByAltText('Khay dâu')).toBeTruthy()
  expect(plain(card)).toContain(`Dâu tây${price}`)
  expect(plain(card)).toContain('Còn 18 suất')
})

test('a product card is one link with its photo, name, place and price, and its rating when it has one', () => {
  render(
    <ProductCard href="/p/non" photo="/non.jpg" alt="Chiếc nón lá" name="Nón lá" place="Yên Bái" price={<Price locale="vi" vnd={95000} />}>
      <Stars label="4,9 trên 5 sao">
        4,9
      </Stars>
    </ProductCard>,
  )
  const card = screen.getByRole('link')
  expect(card.getAttribute('href')).toBe('/p/non')
  expect(plain(card)).toBe('Nón láYên Bái95.000 ₫4,9')
  expect(within(card).getByAltText('Chiếc nón lá')).toBeTruthy()
  expect(within(card).getByRole('img', { name: '4,9 trên 5 sao' }).querySelectorAll('svg')).toHaveLength(1)
})

test('rating stars fill to the nearest star, a badge shows its text, a skeleton is hidden from readers', () => {
  const { container } = render(
    <>
      <Stars value={4.2} label="4,2 trên 5 sao" />
      <Badge count>12</Badge>
      <Skeleton />
    </>,
  )
  const stars = screen.getByRole('img', { name: '4,2 trên 5 sao' })
  expect([stars.querySelectorAll('svg').length, stars.querySelectorAll('[fill=currentColor]').length]).toEqual([5, 4])
  expect(stars.querySelectorAll('[fill=none][stroke=currentColor]')).toHaveLength(1)
  expect(screen.getByText('12')).toBeTruthy()
  expect(container.lastElementChild?.getAttribute('aria-hidden')).toBe('true')
})

test('a photo is one file, or the sized files with the width it is shown at; it loads when it nears the screen', () => {
  const sized = '/catalog/non-400.webp 400w, /catalog/non-800.webp 800w'
  render(
    <>
      <Photo photo="/non.jpg" alt="Một tệp" />
      <ProductCard href="/p/non" photo="/catalog/non-400.webp" srcSet={sized} alt="Nón" name="Nón lá" place="Yên Bái" price="95.000 ₫" />
      <DealCard href="/p/dau" photo="/catalog/dau-400.webp" srcSet={sized} alt="Dâu" name="Dâu tây" locale="vi" vnd={79000} was={was} left="Còn 18 suất" />
    </>,
  )
  const attributes = (alt: string) => ['src', 'srcset', 'sizes', 'loading'].map((name) => screen.getByAltText(alt).getAttribute(name))
  expect(attributes('Một tệp')).toEqual(['/non.jpg', null, null, 'lazy'])
  expect(attributes('Nón')).toEqual(['/catalog/non-400.webp', sized, '(min-width: 60rem) 250px, (min-width: 40rem) 31vw, 45vw', 'lazy'])
  expect(attributes('Dâu')).toEqual(['/catalog/dau-400.webp', sized, '150px', 'lazy'])
})

test('a category chip is a link named by the category alone', () => {
  render(<CategoryChip href="/c/thu-cong" photo="/non.jpg" name="Thủ công" />)
  expect(hrefOf('Thủ công')).toBe('/c/thu-cong')
  expect(document.querySelector('img')?.getAttribute('alt')).toBe('')
})

test.each([
  ['Đồ gốm', 'Đ'],
  ['  ấm trà', 'Ấ'],
  ['<b>', '<'],
  ['', ''],
])('a category chip without a photograph draws the first letter of %j as %j, hidden from a screen reader, and stays a link named by the category', (name, letter) => {
  render(<CategoryChip href="/c/moi" name={name} />)
  const link = document.querySelector('a[href="/c/moi"]')
  expect(link?.querySelector('[aria-hidden="true"]')?.textContent).toBe(letter)
  expect(link?.querySelector('img')).toBeNull()
  expect(link?.querySelector('b')).toBeNull()
  expect(link?.lastChild?.textContent).toBe(name)
})

test.each([
  [3, 'Giỏ hàng, 3 sản phẩm', '3'],
  [0, 'Giỏ hàng, chưa có sản phẩm', undefined],
])('the header with %i in the cart', (cartCount, cartSummary, badge) => {
  const hrefs = { home: '/vi', search: '/vi/search', account: '/vi/sign-in', cart: '/vi/cart' }
  const labels = { home: 'Chợ Mây, về trang chủ', search: 'Tìm sản phẩm', placeholder: 'Tìm nón lá…', submit: 'Tìm', tools: 'Tài khoản', account: 'Đăng nhập', cart: 'Giỏ hàng', cartSummary }
  render(
    <Header hrefs={hrefs} labels={labels} cartCount={cartCount}>
      <ButtonLink href="/en" variant="quiet">
        English
      </ButtonLink>
    </Header>,
  )
  expect(within(screen.getByRole('navigation', { name: 'Tài khoản' })).getAllByRole('link').map((link) => link.getAttribute('href'))).toEqual(['/en', '/vi/sign-in', '/vi/cart'])
  expect([hrefOf('Chợ Mây, về trang chủ'), hrefOf('Đăng nhập'), hrefOf(cartSummary)]).toEqual(['/vi', '/vi/sign-in', '/vi/cart'])
  const search = screen.getByRole('search')
  expect(search.getAttribute('action')).toBe('/vi/search')
  expect(within(search).getByRole<HTMLInputElement>('searchbox', { name: 'Tìm sản phẩm' }).name).toBe('q')
  expect(within(search).getByRole<HTMLButtonElement>('button', { name: 'Tìm' }).type).toBe('submit')
  expect(within(screen.getByRole('link', { name: cartSummary })).queryByText(/^\d+$/)?.textContent).toBe(badge)
})

test('the footer names who built the site, linked to their own site, and links to the source, each link a tap target; without a builder it says neither', () => {
  const builtBy = { label: 'Xây dựng bởi', name: 'Người Làm', site: 'https://nguoi-lam.example', source: { href: 'https://kho.example/cho', label: 'Mã nguồn' } }
  const { unmount } = render(
    <Footer tagline="Chợ." columns={[]} builtBy={builtBy}>
      ©
    </Footer>,
  )
  const line = screen.getByText('Xây dựng bởi', { exact: false })
  expect(plain(line)).toBe('Xây dựng bởi Người Làm · Mã nguồn')
  expect(within(line).getAllByRole('link').map((link) => [link.textContent, link.getAttribute('href'), link.classList.contains('tap')])).toEqual([
    ['Người Làm', 'https://nguoi-lam.example', true],
    ['Mã nguồn', 'https://kho.example/cho', true],
  ])
  unmount()
  render(
    <Footer tagline="Chợ." columns={[]}>
      ©
    </Footer>,
  )
  expect(screen.queryByText('Xây dựng bởi', { exact: false })).toBeNull()
})

test('the footer names each column, and breadcrumbs link every step but the page itself', () => {
  render(
    <>
      <Breadcrumbs label="Đường dẫn" trail={[{ href: '/', label: 'Trang chủ' }, { label: 'Nón lá' }]} />
      <Footer tagline="Chợ của gian hàng nhỏ." columns={[{ title: 'Người mua', links: [{ href: '/help', label: 'Trợ giúp' }] }]}>
        © 2026 Chợ Mây.
      </Footer>
    </>,
  )
  expect(within(screen.getByRole('navigation', { name: 'Người mua' })).getByRole('link').getAttribute('href')).toBe('/help')
  expect(plain(screen.getByRole('contentinfo'))).toContain('Chợ của gian hàng nhỏ.')
  const trail = screen.getByRole('navigation', { name: 'Đường dẫn' })
  expect(within(trail).getAllByRole('link').map((link) => link.textContent)).toEqual(['Trang chủ'])
  expect(within(trail).getByText('Nón lá').getAttribute('aria-current')).toBe('page')
})

test.each([
  [1, undefined, '/c?page=2'],
  [2, '/c?page=1', '/c?page=3'],
  [3, '/c?page=2', undefined],
])('pagination on page %i of 3 links back to %s and on to %s', (page, back, on) => {
  const labels = { nav: 'Phân trang', previous: 'Trước', next: 'Sau', status: `Trang ${page} / 3` }
  render(<Pagination page={page} pages={3} href={(to) => `/c?page=${to}`} labels={labels} />)
  expect([hrefOf('Trước'), hrefOf('Sau')]).toEqual([back, on])
  expect(screen.getByText(`Trang ${page} / 3`)).toBeTruthy()
})

test('tabs mark the current one, an empty state offers its action, an alert is announced by its tone', () => {
  render(
    <>
      <Tabs label="Đơn hàng" tabs={[{ href: '/o', label: 'Tất cả', current: true }, { href: '/o?s=done', label: 'Đã giao' }]} />
      <EmptyState title="Giỏ hàng đang trống" action={<ButtonLink href="/">Dạo chợ</ButtonLink>}>
        Chọn món bạn ưng.
      </EmptyState>
      <Alert title="Đã lưu">Xong.</Alert>
      <Alert tone="error">Ví không đủ tiền.</Alert>
    </>,
  )
  const tabs = within(screen.getByRole('navigation', { name: 'Đơn hàng' })).getAllByRole('link')
  expect(tabs.map((tab) => [tab.getAttribute('href'), tab.getAttribute('aria-current')])).toEqual([['/o', 'page'], ['/o?s=done', null]])
  expect([screen.getByText('Giỏ hàng đang trống').tagName, screen.getByText('Chọn món bạn ưng.').tagName, hrefOf('Dạo chợ')]).toEqual(['P', 'P', '/'])
  expect([plain(screen.getByRole('status')), plain(screen.getByRole('alert'))]).toEqual(['Đã lưuXong.', 'Ví không đủ tiền.'])
})
