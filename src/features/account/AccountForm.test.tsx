// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'
import words from '../../i18n/vi.json'
import { AccountForm } from './AccountForm'
import type { AccountState } from './actions'

afterEach(cleanup)

function sent(answer: AccountState, newAccount = true) {
  const act = vi.fn(async () => answer)
  render(<AccountForm act={act} locale="vi" newAccount={newAccount} text={{ ...words.account, submit: 'Gửi' }} refusals={words.refused} />)
  const typed = { 'Tên hiển thị': 'Người mua thứ hai', Email: 'mua@chomay.example', 'Mật khẩu': 'mật khẩu dài 12' }
  for (const [label, value] of Object.entries(typed)) if (newAccount || label !== 'Tên hiển thị') fireEvent.change(screen.getByLabelText(label), { target: { value } })
  fireEvent.click(screen.getByRole('button', { name: 'Gửi' }))
  return act
}
const said = async () => (await screen.findAllByRole('alert')).map((line) => line.textContent)

test('an email that is taken is said under its field, announced, and the field gets the focus', async () => {
  sent({ refused: 'taken', typed: { name: 'Người mua thứ hai', email: 'mua@chomay.example' } })
  expect(await said()).toEqual(['Email này đã có tài khoản trong bản demo của bạn.'])
  const email = screen.getByLabelText<HTMLInputElement>('Email')
  expect([email.getAttribute('aria-invalid'), email.getAttribute('aria-describedby')]).toEqual(['true', screen.getByRole('alert').id])
  await vi.waitFor(() => expect(document.activeElement).toBe(email))
  expect(email.value).toBe('mua@chomay.example')
})

test('each field the server refuses says why and is announced, under one line for the form, and the first of them gets the focus', async () => {
  sent({ refused: 'invalid', fields: ['password', 'name'] })
  expect(await said()).toEqual(['Hãy xem lại các ô được đánh dấu.', 'Hãy nhập tên hiển thị, tối đa 60 ký tự.', 'Mật khẩu cần từ 8 đến 128 ký tự.'])
  await vi.waitFor(() => expect(document.activeElement).toBe(screen.getByLabelText('Tên hiển thị')))
})

test.each(['wrong', 'limit', 'busy', 'resting'])('a refusal of "%s", which belongs to no field, is announced once and moves no focus', async (refused) => {
  const act = sent({ refused }, false)
  expect(await said()).toEqual([words.refused[refused as keyof typeof words.refused]])
  expect(act).toHaveBeenCalledOnce()
  expect(document.activeElement?.tagName).not.toBe('INPUT')
  expect(screen.queryByLabelText('Tên hiển thị')).toBeNull()
})
