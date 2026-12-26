// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import type { ComponentProps } from 'react'
import { afterEach, expect, test, vi } from 'vitest'
import { dictionary } from '../../i18n/dictionaries'
import type { CartState } from './actions'
import { AddToCart } from './AddToCart'
import { LineControls } from './LineControls'

afterEach(cleanup)

const { cart: text, refused } = dictionary('vi')
const sent = () => vi.fn(async (state: CartState, form: FormData): Promise<CartState> => ({ ...state, quantity: Number(form.get('quantity')) }))
const fields = (form: FormData) => Object.fromEntries(form.entries())
const press = (name: string | RegExp) => act(async () => void fireEvent.click(screen.getByRole('button', { name })))

const box = (changes: Partial<ComponentProps<typeof AddToCart>> = {}) => (
  <AddToCart act={sent()} product="non-la-co-dan-tay" most={10} held={0} cartHref="/vi/cart" text={{ ...text, held: 'Trong giỏ của bạn đã có 3 món này.' }} refusals={refused} {...changes} />
)

function buyBox(changes: Partial<ComponentProps<typeof AddToCart>> = {}) {
  const send = changes.act ?? sent()
  const page = render(box({ ...changes, act: send })).container
  return { send: vi.mocked(send), page }
}

test('the buy box sends the product by its name and the quantity the stepper shows, and nothing about price or stock', async () => {
  const { send, page } = buyBox()
  await press('Thêm một')
  await press('Thêm một')
  expect(within(screen.getByRole('group', { name: 'Số lượng' })).getByRole('status').textContent).toBe('3')
  await press('Thêm vào giỏ')
  expect(send).toHaveBeenCalledTimes(1)
  expect(fields(send.mock.calls[0][1])).toEqual({ product: 'non-la-co-dan-tay', quantity: '3', do: 'add' })
  const said = page.querySelector('form > [role=status]')
  expect([said?.textContent, said?.className]).toEqual(['', 'empty:absolute'])
})

test('the stepper stops at what the cart can still take: ten of one product less what it already holds, and never more than the stock', async () => {
  buyBox({ most: 4, held: 3 })
  expect(screen.getByRole('button', { name: 'Thêm một' }).getAttribute('aria-disabled')).toBe('true')
  expect(screen.getByText(/^Trong giỏ của bạn đã có 3 món này\./).textContent).not.toContain(text.full)
  expect(screen.getByRole('link', { name: 'Xem giỏ hàng' }).getAttribute('href')).toBe('/vi/cart')
  expect(screen.getByRole('link', { name: 'Xem giỏ hàng' }).classList.contains('tap')).toBe(true)
})

test('a cart that holds all it may of a product offers no button, says so, and leads to the cart', () => {
  buyBox({ most: 3, held: 3 })
  expect(screen.queryByRole('button')).toBeNull()
  expect(screen.getByText(/^Trong giỏ của bạn đã có 3 món này\./).textContent).toContain(text.full)
  expect(screen.getByRole('link', { name: 'Xem giỏ hàng' })).toBeTruthy()
})

test('when an add takes the last room the button that had the focus goes, and the focus moves to the link to the cart', () => {
  const { rerender } = render(box({ most: 3, held: 1 }))
  screen.getByRole('button', { name: 'Thêm vào giỏ' }).focus()
  rerender(box({ most: 3, held: 2 }))
  expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Thêm vào giỏ' }))
  rerender(box({ most: 3, held: 3 }))
  expect(document.activeElement).toBe(screen.getByRole('link', { name: 'Xem giỏ hàng' }))
  cleanup()
  render(box({ most: 3, held: 3 }))
  expect(document.activeElement).toBe(document.body)
})

test('a product without stock offers nothing to press', () => {
  const { page } = buyBox({ most: 0 })
  expect(page.querySelectorAll('button, a')).toHaveLength(0)
})

test.each(Object.entries({ soldOut: refused.soldOut, own: refused.own, role: refused.role, full: refused.full, limit: refused.limit, 'not-a-code': refused.unavailable }))(
  'a refusal of %s is announced under the buy box in words',
  async (code, words) => {
    buyBox({ act: vi.fn(async () => ({ refused: code })) })
    await press('Thêm vào giỏ')
    expect(screen.getByRole('alert').textContent).toBe(words)
  },
)

function line(changes: Partial<ComponentProps<typeof LineControls>> = {}) {
  const send = changes.act ?? sent()
  render(cart({ ...changes, act: send }))
  return vi.mocked(send)
}

function cart(changes: Partial<ComponentProps<typeof LineControls>> = {}, lineShown = true) {
  const labels = { ...text, quantity: 'Số lượng Nón lá', removeNamed: 'Xóa Nón lá khỏi giỏ', removed: 'Đã xóa Nón lá khỏi giỏ.' }
  return (
    <main>
      <h1 tabIndex={-1}>Giỏ hàng</h1>
      <p role="status" />
      {lineShown && <LineControls act={sent()} product="non-la-co-dan-tay" quantity={2} most={10} labels={labels} refusals={refused} {...changes} />}
    </main>
  )
}

test('once a removed line has left the page, the focus is on the heading of the cart and a status line beside it says what was removed', async () => {
  const act = vi.fn(async () => ({ quantity: 0 }))
  const { rerender } = render(cart({ act }))
  const remove = screen.getByRole('button', { name: 'Xóa Nón lá khỏi giỏ' })
  remove.focus()
  await press('Xóa Nón lá khỏi giỏ')
  expect([document.activeElement, screen.getAllByRole('status').at(0)?.textContent]).toEqual([remove, ''])
  rerender(cart({ act }, false))
  expect([document.activeElement, screen.getByRole('status').textContent]).toEqual([screen.getByRole('heading', { name: 'Giỏ hàng' }), 'Đã xóa Nón lá khỏi giỏ.'])
})

test('a line that leaves the page for another reason, after a refused removal or a tap on its stepper, moves no focus and says nothing', async () => {
  const act = vi.fn(async (_: CartState, form: FormData) => (form.get('do') === 'remove' ? { refused: 'limit' } : { quantity: 3 }))
  const { rerender } = render(cart({ act }))
  await press('Xóa Nón lá khỏi giỏ')
  expect(screen.getByRole('alert').textContent).toBe(refused.limit)
  await press('Thêm một')
  rerender(cart({ act }, false))
  expect([document.activeElement, screen.getByRole('status').textContent]).toEqual([document.body, ''])
})

test('a tap on the stepper of a line asks for that quantity of that product, and shows it at once', async () => {
  const send = line()
  await press('Thêm một')
  expect(fields(send.mock.calls[0][1])).toEqual({ do: 'set', product: 'non-la-co-dan-tay', quantity: '3' })
  await press('Bớt một')
  expect(fields(send.mock.calls[1][1])).toEqual({ do: 'set', product: 'non-la-co-dan-tay', quantity: '1' })
  expect(screen.getByRole('group', { name: 'Số lượng Nón lá' })).toBeTruthy()
})

test('the remove button of a line names its product and asks to remove it', async () => {
  const send = line()
  await press('Xóa Nón lá khỏi giỏ')
  expect(fields(send.mock.calls[0][1])).toEqual({ product: 'non-la-co-dan-tay', do: 'remove' })
  expect(screen.getByRole('button', { name: 'Xóa Nón lá khỏi giỏ' }).textContent).toBe('Xóa')
})

test('a line cannot be stepped past its stock, a line that is not sold keeps only its remove button, and a refusal is announced', async () => {
  line({ quantity: 5, most: 3 })
  expect(within(screen.getByRole('group')).getByRole('status').textContent).toBe('3')
  expect(screen.getByRole('button', { name: 'Thêm một' }).getAttribute('aria-disabled')).toBe('true')
  cleanup()
  line({ most: 0, act: vi.fn(async () => ({ refused: 'gone' })) })
  expect(screen.getAllByRole('button').map((button) => button.textContent)).toEqual(['Xóa'])
  await press('Xóa Nón lá khỏi giỏ')
  expect(screen.getByRole('alert').textContent).toBe(refused.gone)
})
