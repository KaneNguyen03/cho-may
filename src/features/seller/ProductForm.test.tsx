// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'
import words from '../../i18n/vi.json'
import type { SellerState } from './actions'
import { ProductForm } from './ProductForm'

afterEach(cleanup)

const text = words.seller
const cup = { slug: 'coc-su', title: 'Cốc sứ', description: 'Cốc sứ dày.', category: 'nha-cua', priceVnd: 99_000, dealPriceVnd: 69_000, stock: 12, photos: [] }
const picker = { choose: text.choose, library: text.library, chosen: text.chosen, cover: text.cover, remove: text.remove, doneChoosing: text.doneChoosing, noPhoto: text.noPhoto, close: text.close }

function sent(answer: SellerState) {
  const act = vi.fn(async () => answer)
  render(<ProductForm act={act} locale="vi" product={cup} categories={[{ slug: 'nha-cua', name: 'Nhà cửa' }]} library={[]} most={4} listHref="/vi/seller/products" text={{ ...text, submit: 'Lưu thay đổi' }} picker={picker} wrong={text.wrong} said={text.refused} />)
  fireEvent.click(screen.getByRole('button', { name: 'Lưu thay đổi' }))
  return act
}
const said = async () => (await screen.findAllByRole('alert')).map((line) => line.textContent)

test('a save refused for the stock the form showed says so under the stock field, which takes the focus, not in a line that names nothing', async () => {
  sent({ refused: 'invalid', fields: ['stockSeen'], typed: { stock: '9999' } })
  expect(await said()).toEqual(['Hãy xem lại các ô được đánh dấu.', 'Số lượng là số nguyên từ 0 đến 9.999.'])
  const stock = screen.getByLabelText<HTMLInputElement>('Số lượng trong kho')
  expect([stock.getAttribute('aria-invalid'), stock.value]).toEqual(['true', '9999'])
  await vi.waitFor(() => expect(document.activeElement).toBe(stock))
})

test('the form sends the stock it showed beside the stock that is typed, and a field no part of the form shows is answered in one line', async () => {
  const act = sent({ refused: 'invalid', fields: ['product'] })
  expect(await said()).toEqual(['Chưa làm được việc này. Mời bạn thử lại.'])
  const form = act.mock.calls[0] as unknown as [SellerState, FormData]
  expect([form[1].get('stockSeen'), form[1].get('stock'), form[1].get('product')]).toEqual(['12', '12', 'coc-su'])
})
