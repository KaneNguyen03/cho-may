// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { FilterSheet } from './FilterSheet'

const sheet = () => document.querySelector('dialog')!
const inSheet = (selector: string) => sheet().querySelector<HTMLElement>(selector)!

beforeEach(() => {
  Object.assign(HTMLDialogElement.prototype, {
    showModal: vi.fn(function (this: HTMLDialogElement) {
      this.setAttribute('open', '')
    }),
    close: vi.fn(function (this: HTMLDialogElement) {
      this.removeAttribute('open')
    }),
  })
  render(
    <FilterSheet label="Bộ lọc (1)" title="Bộ lọc" close="Đóng bộ lọc">
      <form onSubmit={(event) => event.preventDefault()}>
        <label>
          <input type="checkbox" name="stock" /> Còn hàng
        </label>
        <button type="submit">Xem kết quả</button>
        <a href="#bo-loc">Xóa bộ lọc</a>
      </form>
    </FilterSheet>,
  )
})

afterEach(cleanup)

test('the filter sheet is a closed, named dialog until its button opens it as a modal', () => {
  expect(sheet().open).toBe(false)
  fireEvent.click(screen.getByRole('button', { name: 'Bộ lọc (1)' }))
  expect(sheet().showModal).toHaveBeenCalledOnce()
  expect(sheet().open).toBe(true)
  expect(screen.getByRole('dialog', { name: 'Bộ lọc' })).toBe(sheet())
  expect(screen.getByRole('heading', { level: 2, name: 'Bộ lọc' }).id).toBe(sheet().getAttribute('aria-labelledby'))
})

test.each([
  ['its close button', () => fireEvent.click(screen.getByRole('button', { name: 'Đóng bộ lọc' }))],
  ['a press outside it', () => fireEvent.pointerDown(sheet()) && fireEvent.click(sheet())],
  ['sending its form', () => fireEvent.submit(inSheet('form'))],
  ['following a link in it', () => fireEvent.click(inSheet('a'))],
])('%s closes the open sheet', (_, act) => {
  fireEvent.click(screen.getByRole('button', { name: 'Bộ lọc (1)' }))
  act()
  expect(sheet().open).toBe(false)
})

test('a press that starts inside the sheet and ends outside it leaves it open', () => {
  fireEvent.click(screen.getByRole('button', { name: 'Bộ lọc (1)' }))
  fireEvent.pointerDown(inSheet('label'))
  fireEvent.click(sheet())
  expect(sheet().open).toBe(true)
})

test('a press on a control inside the sheet leaves it open', () => {
  fireEvent.click(screen.getByRole('button', { name: 'Bộ lọc (1)' }))
  fireEvent.click(inSheet('input'))
  expect(sheet().open).toBe(true)
  expect(sheet().close).not.toHaveBeenCalled()
})

test('the opening and closing buttons carry the 44 px tap target', () => {
  const buttons = [...document.querySelectorAll('button[type=button]')]
  expect(buttons).toHaveLength(2)
  expect(buttons.filter((button) => !button.classList.contains('tap'))).toEqual([])
})
