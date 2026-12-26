// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import type { ComponentProps } from 'react'
import { afterEach, expect, test, vi } from 'vitest'
import { dictionary } from '../../i18n/dictionaries'
import type { CheckoutState } from './actions'
import { CheckoutForm } from './CheckoutForm'

afterEach(cleanup)

const { checkout: text, refused } = dictionary('vi')
const saved = { recipient: 'Người mua thử', phone: '0123 456 780', line: '12 ngõ Chợ Mây', province: 'Hà Nội' }
const said = { ...refused, ...text.said }
const fields = (form: FormData) => Object.fromEntries(form.entries())
const press = () => act(async () => void fireEvent.click(screen.getByRole('button', { name: 'Đặt hàng' })))
const type = (name: string, value: string) => fireEvent.change(screen.getByRole('textbox', { name }), { target: { value } })
const alert = () => within(screen.getByRole('region', { name: 'Tổng thanh toán' })).queryByRole('alert')?.textContent

function checkout(answer: (form: FormData) => Promise<CheckoutState>, changes: Partial<ComponentProps<typeof CheckoutForm>> = {}) {
  const send = vi.fn((_: CheckoutState, form: FormData) => answer(form))
  const shown = (
    <CheckoutForm act={send} locale="vi" press="the-key" seen="the-mark" saved={saved} provinces={['Hà Nội', 'Huế']} text={text} wrong={text.wrong} said={said} totals={<p>294.000 ₫</p>} {...changes}>
      <p>Mây Tre Lá</p>
    </CheckoutForm>
  )
  return { send, page: render(shown).container }
}

test('a press sends the key and the mark the server gave the form, the address and the payment method, and no price, quantity or total', async () => {
  const { send } = checkout(async () => ({}))
  type('Người nhận', 'Trần Thị Mây')
  fireEvent.click(screen.getByRole('radio', { name: 'Ví demo' }))
  await press()
  expect(send).toHaveBeenCalledTimes(1)
  expect(fields(send.mock.calls[0][1])).toEqual({ locale: 'vi', key: 'the-key', seen: 'the-mark', ...saved, recipient: 'Trần Thị Mây', payment: 'wallet' })
})

test('the saved address fills the form, cash on delivery is chosen first, and every field and choice has its name', () => {
  const { page } = checkout(async () => ({}))
  expect(['Người nhận', 'Số điện thoại', 'Số nhà, tên đường, phường xã'].map((name) => (screen.getByRole('textbox', { name }) as HTMLInputElement).value)).toEqual([saved.recipient, saved.phone, saved.line])
  expect((screen.getByRole('combobox', { name: 'Tỉnh, thành phố' }) as HTMLSelectElement).value).toBe('Hà Nội')
  expect(within(screen.getByRole('radiogroup', { name: 'Thanh toán' })).getAllByRole('radio').map((radio) => (radio as HTMLInputElement).checked)).toEqual([true, false])
  expect([...page.querySelectorAll('h2')].map((heading) => heading.textContent)).toEqual(['Địa chỉ nhận hàng', 'Thanh toán', 'Tổng thanh toán'])
  expect([...page.querySelectorAll('a[href], button, label:has([type=radio])')].filter((control) => !control.classList.contains('tap'))).toEqual([])
})

test('a refusal is said beside the button; a wrong field is marked, says why and takes the focus; what was typed and chosen stays', async () => {
  const typed = { ...saved, phone: '123', province: '', payment: 'wallet' }
  checkout(async () => ({ refused: 'invalid', fields: ['phone', 'province'], typed }))
  await press()
  expect(alert()).toBe('Hãy xem lại các ô được đánh dấu.')
  const phone = screen.getByRole('textbox', { name: 'Số điện thoại' }) as HTMLInputElement
  expect([phone.value, phone.getAttribute('aria-invalid'), document.activeElement === phone]).toEqual(['123', 'true', true])
  expect(screen.getByText('Số điện thoại cần 10 hoặc 11 chữ số và bắt đầu bằng số 0.').id).toBe(phone.getAttribute('aria-describedby')?.split(' ')[0])
  expect(screen.getByText('Hãy chọn một tỉnh, thành phố trong danh sách.')).toBeTruthy()
  expect(screen.getByRole('textbox', { name: 'Người nhận' }).hasAttribute('aria-invalid')).toBe(false)
  expect((screen.getByRole('radio', { name: 'Ví demo' }) as HTMLInputElement).checked).toBe(true)
})

test.each(['wallet', 'changed', 'limit', 'soldOut'] as const)('a press refused as %s says so in the words of the checkout', async (why) => {
  checkout(async () => ({ refused: why }))
  await press()
  expect(alert()).toBe(text.said[why])
})

test('when no answer comes back the form says the outcome is not known, keeps what was typed, and sends the same key and mark with the next press', async () => {
  const answers = [Promise.reject(new Error('Failed to fetch')), Promise.resolve({})]
  const { send } = checkout(() => answers.shift()!)
  type('Người nhận', 'Trần Thị Mây')
  await press()
  expect(alert()).toBe(text.said.unsure)
  expect((screen.getByRole('textbox', { name: 'Người nhận' }) as HTMLInputElement).value).toBe('Trần Thị Mây')
  await press()
  expect(send.mock.calls.map(([, form]) => [form.get('key'), form.get('seen'), form.get('recipient')])).toEqual(Array(2).fill(['the-key', 'the-mark', 'Trần Thị Mây']))
  expect(alert()).toBeUndefined()
})

test('while a press is on its way the form is busy and says so, and a second press of the button sends nothing', async () => {
  let answer: (state: CheckoutState) => void = () => undefined
  const { send, page } = checkout(() => new Promise<CheckoutState>((resolve) => (answer = resolve)))
  await press()
  const button = screen.getByRole('button', { name: 'Đặt hàng' })
  expect([button.getAttribute('aria-busy'), page.querySelector('form')?.getAttribute('aria-busy'), screen.getByRole('status').textContent]).toEqual(['true', 'true', text.placing])
  await press()
  expect(send).toHaveBeenCalledTimes(1)
  await act(async () => answer({}))
  expect([button.getAttribute('aria-busy'), screen.getByRole('status').textContent]).toEqual([null, ''])
})
