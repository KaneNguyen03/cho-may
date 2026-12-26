// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'
import { longestQuery } from '../domain/text'
import { HeaderQuery } from './HeaderQuery'
import { LanguageSwitch } from './LanguageSwitch'

const address = vi.hoisted(() => ({ path: '/vi', search: '' }))
vi.mock('next/navigation', () => ({
  usePathname: () => address.path,
  useSearchParams: () => new URLSearchParams(address.search),
}))

afterEach(() => {
  cleanup()
  window.history.replaceState(null, '', '/')
})

function switched(path: string, search = '', locale = 'vi') {
  Object.assign(address, { path, search })
  const other = locale === 'vi' ? 'en' : 'vi'
  render(<LanguageSwitch locale={locale} other={other} label="Ngôn ngữ kia" />)
  const link = screen.getByRole('link', { name: 'Ngôn ngữ kia' })
  cleanup()
  return [link.getAttribute('href'), link.getAttribute('hreflang'), link.getAttribute('lang')]
}

test.each([
  ['/vi', '', '/en'],
  ['/vi/p/non-la-co-dan-tay', '', '/en/p/non-la-co-dan-tay'],
  ['/vi/c/thu-cong', 'sort=price-asc&price=100-300&page=2', '/en/c/thu-cong?sort=price-asc&price=100-300&page=2'],
  ['/vi/search', 'q=c%C3%A0+ph%C3%AA&sort=rating', '/en/search?q=c%C3%A0+ph%C3%AA&sort=rating'],
  ['/vi/vi/video', '', '/en/vi/video'],
  ['/vi/search', 'q=%22%3E%3Cscript%3E&next=//evil.example', '/en/search?q=%22%3E%3Cscript%3E&next=%2F%2Fevil.example'],
])('from %s?%s the language switch leads to the same page in English, with its address parameters', (path, search, there) => {
  expect(switched(path, search)).toEqual([there, 'en', 'en'])
})

test('the switch works the other way, and an address outside the language leads to the other home page', () => {
  expect(switched('/en/shop/may-tre-la', 'page=2', 'en')).toEqual(['/vi/shop/may-tre-la?page=2', 'vi', 'vi'])
  expect(switched('/english', '', 'en')).toEqual(['/vi', 'vi', 'vi'])
  expect(switched('//evil.example/en', '', 'en')).toEqual(['/vi', 'vi', 'vi'])
})

const box = () => screen.getByRole<HTMLInputElement>('searchbox', { name: 'Tìm sản phẩm' })

test('on the results page the search box holds the query that was asked, tidied and cut', () => {
  window.history.replaceState(null, '', '/vi/search?q=%20c%C3%A0%20%20ph%C3%AA&sort=rating')
  render(<HeaderQuery aria-label="Tìm sản phẩm" />)
  expect([box().value, box().name, box().maxLength]).toEqual(['cà phê', 'q', longestQuery])
  cleanup()
  window.history.replaceState(null, '', `/en/search?q=${'x'.repeat(500)}`)
  render(<HeaderQuery aria-label="Tìm sản phẩm" />)
  expect(box().value).toBe('x'.repeat(longestQuery))
})

test('the search box starts empty on every other page, and never replaces what is being typed', () => {
  window.history.replaceState(null, '', '/vi/c/thu-cong?q=gom')
  render(<HeaderQuery aria-label="Tìm sản phẩm" />)
  expect(box().value).toBe('')
  cleanup()
  window.history.replaceState(null, '', '/vi/search?q=gom')
  render(<HeaderQuery aria-label="Tìm sản phẩm" defaultValue="nón" />)
  expect(box().value).toBe('nón')
})
