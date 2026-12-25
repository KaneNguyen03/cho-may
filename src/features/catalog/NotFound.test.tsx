// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, expect, test } from 'vitest'
import { NotFound, notFoundMetadata } from './NotFound'

afterEach(cleanup)

test.each([
  ['vi', 'Không tìm thấy trang này', 'Về trang chủ'],
  ['en', 'This page is not here', 'Back to the home page'],
] as const)('under /%s the not-found page says "%s" and leads home', (locale, title, label) => {
  const page = render(<NotFound locale={locale} />).container
  expect(page.querySelectorAll('main#main')).toHaveLength(1)
  expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(title)
  const link = screen.getByRole('link', { name: label })
  expect(link.getAttribute('href')).toBe(`/${locale}`)
  expect(link.classList.contains('tap')).toBe(true)
  expect(notFoundMetadata(locale)).toEqual({ title: `${title} · Chợ Mây`, robots: { index: false } })
})
