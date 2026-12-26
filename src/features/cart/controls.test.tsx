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

function buyBox(changes: Partial<ComponentProps<typeof AddToCart>> = {}) {
  const send = changes.act ?? sent()
  const page = render(
    <AddToCart act={send} product="non-la-co-dan-tay" most={10} held={0} cartHref="/vi/cart" text={{ ...text, held: 'Trong giỏ của bạn đã có 3 món này.' }} refusals={refused} {...changes} />,
  ).container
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
  expect(page.querySelector('[role=status].empty\\:hidden')?.textContent).toBe('')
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
  const labels = { ...text, quantity: 'Số lượng Nón lá', removeNamed: 'Xóa Nón lá khỏi giỏ' }
  render(<LineControls act={send} product="non-la-co-dan-tay" quantity={2} most={10} labels={labels} refusals={refused} {...changes} />)
  return vi.mocked(send)
}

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
