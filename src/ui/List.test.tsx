// @vitest-environment jsdom
import { cleanup, render, screen, within } from '@testing-library/react'
import { afterEach, expect, test } from 'vitest'
import { List } from './List'

afterEach(cleanup)

const columns = [{ label: 'Sản phẩm', wide: true }, { label: 'Giá', end: true }, { label: 'Kho' }, { label: 'Thao tác', wide: true }]
const rows = [
  { key: 'non', cells: ['Nón lá', '95.000 ₫', 'Còn 40', <button key="sua" type="button">Sửa</button>] },
  { key: 'coc', cells: ['Cốc sứ', '69.000 ₫', 'Hết hàng', <button key="sua" type="button">Sửa</button>] },
]

test('a list is a table with a name, a header for every column and a row for every item, whatever lays it out', () => {
  render(<List label="Sản phẩm của gian hàng" columns={columns} rows={rows} />)
  const table = screen.getByRole('table', { name: 'Sản phẩm của gian hàng' })
  expect(within(table).getAllByRole('columnheader').map((header) => header.textContent)).toEqual(['Sản phẩm', 'Giá', 'Kho', 'Thao tác'])
  const [, ...items] = within(table).getAllByRole('row')
  expect(items.map((row) => within(row).getAllByRole('cell').map((cell) => cell.lastChild?.textContent))).toEqual([['Nón lá', '95.000 ₫', 'Còn 40', 'Sửa'], ['Cốc sứ', '69.000 ₫', 'Hết hàng', 'Sửa']])
})

test('on a phone the header is kept for a screen reader only, each row is a card, and a cell shows its column\'s name unless its column is wide', () => {
  const { container } = render(<List label="Sản phẩm" columns={columns} rows={rows} />)
  expect([container.querySelector('thead')?.className.includes('sr-only'), container.querySelector('thead')?.className.includes('lg:not-sr-only')]).toEqual([true, true])
  expect([container.querySelector('tbody tr')?.className.startsWith('grid '), container.querySelector<HTMLElement>('tbody tr')?.style.gridTemplateColumns]).toEqual([true, 'repeat(2, minmax(0px, 1fr))'])
  const cells = [...container.querySelectorAll('tbody tr:first-child td')]
  expect(cells.map((cell) => cell.querySelector('span[aria-hidden=true]')?.textContent)).toEqual([undefined, 'Giá', 'Kho', undefined])
  expect(cells.map((cell) => cell.className.includes('col-span-full'))).toEqual([true, false, false, true])
  expect(cells.every((cell) => cell.className.includes('min-w-0'))).toBe(true)
})
