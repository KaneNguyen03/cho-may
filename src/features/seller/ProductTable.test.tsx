// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeAll, expect, test, vi } from 'vitest'
import type { SellerState } from './actions'
import { ProductTable, type Row } from './ProductTable'

beforeAll(() => {
  HTMLDialogElement.prototype.close ??= function close(this: HTMLDialogElement) {
    this.removeAttribute('open')
  }
})
afterEach(cleanup)

type Act = (state: SellerState, form: FormData) => Promise<SellerState>
const words = ['label', 'product', 'state', 'price', 'stock', 'actions', 'edit', 'hide', 'show', 'delete', 'deleteTitle', 'deleteConfirm', 'keep', 'close', 'was', 'saving'] as const
const text = Object.fromEntries(words.map((word) => [word, word])) as Record<(typeof words)[number], string>
const cup: Row = { slug: 'coc-su', title: 'Cốc sứ', status: 'Đang bán', tone: 'delivered', priceVnd: 99_000, dealPriceVnd: null, stock: 'Còn 12', soldOut: false, editHref: '/vi/seller/products/edit?slug=coc-su', move: 'hide', deleteNote: 'Xóa Cốc sứ?' }
const table = (act: Act, rows: Row[]) => <ProductTable act={act} locale="vi" rows={rows} text={text} messages={{ deleted: 'Đã xóa sản phẩm.' }} said={{ unavailable: 'Chưa làm được.' }} />

test('after a product is deleted its row and the button that was pressed are gone, and what was done takes the focus', async () => {
  const act = vi.fn<Act>(async () => ({ done: 'deleted' }))
  const { rerender, container } = render(table(act, [cup]))
  fireEvent.submit(container.querySelector('dialog form:not([method])') as HTMLFormElement)
  await vi.waitFor(() => expect(act).toHaveBeenCalledOnce())
  expect(Object.fromEntries(act.mock.calls[0][1])).toEqual({ product: 'coc-su', do: 'delete' })
  rerender(table(act, []))
  const said = await screen.findByText('Đã xóa sản phẩm.')
  await vi.waitFor(() => expect(document.activeElement).toBe(said.closest('[tabindex="-1"]')))
  expect(container.querySelector('table')?.contains(document.activeElement)).toBe(false)
})
