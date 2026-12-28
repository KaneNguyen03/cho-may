// @vitest-environment jsdom
import { cleanup, render } from '@testing-library/react'
import { afterAll, beforeAll, expect, test } from 'vitest'
import StyleguidePage, { metadata } from './page'

let page: HTMLElement
let controls: HTMLElement[]

beforeAll(() => {
  page = render(<StyleguidePage />).container
  controls = [...page.querySelectorAll<HTMLElement>('a[href], button, input:not([type=hidden], [hidden]), select, textarea')]
})
afterAll(cleanup)

const describe = (control: Element) => `${control.tagName.toLowerCase()} "${control.getAttribute('aria-label') ?? control.textContent}"`

test('the style guide asks search engines not to list it: it is one page in one language, outside the market', () => {
  expect(metadata.robots).toEqual({ index: false })
  expect(metadata.alternates).toBeUndefined()
})

test('the style guide has a section for each group of components', () => {
  expect([...page.querySelectorAll('h2')].filter((heading) => !heading.closest('dialog')).map((heading) => heading.textContent)).toEqual([
    'Nền tảng',
    'Nút bấm',
    'Biểu mẫu',
    'Giá, nhãn và sao',
    'Thẻ sản phẩm',
    'Thẻ chợ chớp',
    'Danh mục',
    'Danh sách, hộp thoại và tiến trình',
    'Điều hướng',
    'Trạng thái',
    'Về Chợ Mây',
    'Người mua',
    'Người bán',
  ])
  expect([...page.querySelectorAll('dialog h2')].map((heading) => heading.textContent)).toEqual(['Hủy đơn từ Mây Tre Lá?', 'Hủy đơn từ Mây Tre Lá?', 'Thư viện ảnh', 'Thư viện ảnh', 'Thư viện ảnh'])
  expect(controls.length).toBeGreaterThan(70)
})

test('every control, or the label of a checkbox or a radio, carries the 44 px tap target', () => {
  const target = (control: Element) => (control.matches('[type=checkbox], [type=radio]') ? control.closest('label') : control)
  expect(controls.filter((control) => !target(control)?.classList.contains('tap')).map(describe)).toEqual([])
})

test('no control hides its focus ring unless the frame around it shows one', () => {
  const hidden = controls.filter(
    (control) => /(^|\s)outline-(none|hidden|0)(\s|$)/.test(control.className) && !control.closest('.focus-within\\:outline-3'),
  )
  expect(hidden.map(describe)).toEqual([])
})

test('a control whose focus ring falls on pine draws it in ochre', () => {
  const ring = (control: Element) => control.className.match(/(?:^|\s)(?:focus-visible:)?outline-([a-z]+(?:-[a-z]+)?)(?=\s|$)/)?.[1]
  const onPine = controls.filter((control) => control.parentElement?.closest('.bg-pine'))
  const pineWithRingInside = controls.filter(
    (control) => control.classList.contains('bg-pine') && /(?:^|[\s:])-outline-offset-/.test(control.className),
  )
  expect([onPine.length, pineWithRingInside.length]).toEqual([6, 2])
  expect(onPine.filter((control) => (ring(control) ?? 'ochre') !== 'ochre').map(describe)).toEqual([])
  expect(pineWithRingInside.filter((control) => ring(control) !== 'ochre').map(describe)).toEqual([])
})

test('the style guide has one main landmark, headings in order, an alt on every photo and a name on every input', () => {
  expect(page.querySelectorAll('main')).toHaveLength(1)
  const levels = [...page.querySelectorAll('h1, h2, h3, h4, h5, h6')].map((heading) => Number(heading.tagName[1]))
  expect(levels[0]).toBe(1)
  expect(levels.filter((level, index) => level === 1 || level > (levels[index - 1] ?? 0) + 1)).toEqual([1])
  expect([...page.querySelectorAll('img')].filter((photo) => !photo.hasAttribute('alt'))).toEqual([])
  const unnamed = [...page.querySelectorAll<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>('input:not([type=hidden], [hidden]), select, textarea')].filter(
    (input) => !input.labels?.length && !input.getAttribute('aria-label'),
  )
  expect(unnamed.map(describe)).toEqual([])
})
