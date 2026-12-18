// @vitest-environment jsdom
import { cleanup, render } from '@testing-library/react'
import { afterAll, beforeAll, expect, test } from 'vitest'
import StyleguidePage from './page'

let page: HTMLElement
let controls: HTMLElement[]

beforeAll(() => {
  page = render(<StyleguidePage />).container
  controls = [...page.querySelectorAll<HTMLElement>('a[href], button, input, select')]
})
afterAll(cleanup)

const describe = (control: Element) => `${control.tagName.toLowerCase()} "${control.getAttribute('aria-label') ?? control.textContent}"`

test('the style guide has a section for each group of components', () => {
  expect([...page.querySelectorAll('h2')].map((heading) => heading.textContent)).toEqual([
    'Nền tảng',
    'Nút bấm',
    'Biểu mẫu',
    'Giá, nhãn và sao',
    'Thẻ sản phẩm',
    'Thẻ chợ chớp',
    'Danh mục',
    'Điều hướng',
    'Trạng thái',
    'Về Chợ Mây',
    'Người mua',
    'Người bán',
  ])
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

test('the style guide has one main landmark, headings in order, an alt on every photo and a name on every input', () => {
  expect(page.querySelectorAll('main')).toHaveLength(1)
  const levels = [...page.querySelectorAll('h1, h2, h3, h4, h5, h6')].map((heading) => Number(heading.tagName[1]))
  expect(levels[0]).toBe(1)
  expect(levels.filter((level, index) => level === 1 || level > (levels[index - 1] ?? 0) + 1)).toEqual([1])
  expect([...page.querySelectorAll('img')].filter((photo) => !photo.hasAttribute('alt'))).toEqual([])
  const unnamed = [...page.querySelectorAll<HTMLInputElement | HTMLSelectElement>('input, select')].filter(
    (input) => !input.labels?.length && !input.getAttribute('aria-label'),
  )
  expect(unnamed.map(describe)).toEqual([])
})
