// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'
import { dictionary } from '../../i18n/dictionaries'
import { NotFound } from './NotFound'

const address = vi.hoisted(() => ({ params: {} as Record<string, string | string[]> }))
vi.mock('next/navigation', () => ({ useParams: () => address.params }))

const texts = { vi: dictionary('vi').notFound, en: dictionary('en').notFound }

afterEach(cleanup)

test.each([
  ['vi', 'Không tìm thấy trang này', 'Về trang chủ', '/vi'],
  ['en', 'This page is not here', 'Back to the home page', '/en'],
  ['fr', 'Không tìm thấy trang này', 'Về trang chủ', '/vi'],
  ['__proto__', 'Không tìm thấy trang này', 'Về trang chủ', '/vi'],
])('under /%s the not-found page says "%s" and leads home', (locale, title, label, home) => {
  address.params = { locale, rest: ['gio-hang'] }
  const page = render(<NotFound texts={texts} />).container
  expect(page.querySelectorAll('main#main')).toHaveLength(1)
  expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(title)
  const link = screen.getByRole('link', { name: label })
  expect(link.getAttribute('href')).toBe(home)
  expect(link.classList.contains('tap')).toBe(true)
})

test('with no language in the address it speaks Vietnamese', () => {
  address.params = {}
  render(<NotFound texts={texts} />)
  expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Không tìm thấy trang này')
})
