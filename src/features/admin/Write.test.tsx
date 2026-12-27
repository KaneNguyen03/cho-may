// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'
import words from '../../i18n/vi.json'
import type { AdminState } from './actions'
import { Said } from './Said'
import { Write } from './Write'

afterEach(cleanup)
HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) {
  this.open = true
}
HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) {
  this.open = false
}

type Act = (state: AdminState, form: FormData) => Promise<AdminState>
const text = { moving: words.admin.moving, done: words.admin.done, said: { ...words.admin.said, ...words.admin.vouchers.said } }
const fields = [
  { name: 'code', label: 'Mã', required: true },
  { name: 'kind', label: 'Loại giảm', options: [{ value: 'percent', label: 'Phần trăm' }, { value: 'fixed', label: 'Số tiền' }], defaultValue: 'percent' },
  { name: 'value', label: 'Mức giảm', required: true },
]
const sentTo = (act: ReturnType<typeof vi.fn<Act>>, call = 0) => Object.fromEntries(act.mock.calls[call][1])

test('a form on the page sends its fields with what it names; a field that was wrong says so under itself and takes the focus, what was typed stays, any other refusal is said above the form, and what was done by the line of the page', async () => {
  const typed = { code: 'tet2027', kind: 'fixed', value: '150' }
  const act = vi.fn<Act>(async () => ({ refused: 'invalid', fields: ['value'], typed }))
  render(
    <Said>
      <Write act={act} send={{ do: 'newVoucher' }} fields={fields} submit="Tạo mã" wrong={words.admin.vouchers.wrong} {...text} />
    </Said>,
  )
  expect(screen.getByLabelText<HTMLSelectElement>('Loại giảm').value).toBe('percent')
  fireEvent.change(screen.getByLabelText('Mã'), { target: { value: 'tet2027' } })
  fireEvent.change(screen.getByLabelText('Loại giảm'), { target: { value: 'fixed' } })
  fireEvent.change(screen.getByLabelText('Mức giảm'), { target: { value: '150' } })
  fireEvent.click(screen.getByRole('button', { name: 'Tạo mã' }))
  expect((await screen.findByRole('alert')).textContent).toBe(words.admin.vouchers.wrong.value)
  expect(sentTo(act)).toEqual({ do: 'newVoucher', ...typed })
  const wrong = screen.getByLabelText<HTMLInputElement>('Mức giảm')
  expect([wrong.getAttribute('aria-invalid'), wrong.value, screen.getByLabelText<HTMLInputElement>('Mã').value, screen.getByLabelText<HTMLSelectElement>('Loại giảm').value]).toEqual(['true', '150', 'tet2027', 'fixed'])
  await vi.waitFor(() => expect(document.activeElement).toBe(wrong))
  act.mockResolvedValue({ refused: 'taken', typed })
  fireEvent.click(screen.getByRole('button', { name: 'Tạo mã' }))
  await vi.waitFor(() => expect(screen.getAllByRole('alert').map((line) => line.textContent)).toEqual([words.admin.vouchers.said.taken]))
  expect(screen.getByLabelText<HTMLInputElement>('Mã').value).toBe('tet2027')
  act.mockResolvedValue({ done: 'newVoucher' })
  fireEvent.click(screen.getByRole('button', { name: 'Tạo mã' }))
  const line = await screen.findByText(words.admin.done.newVoucher)
  expect([line.getAttribute('role'), screen.queryAllByRole('alert').map((alert) => alert.textContent)], 'the line that says it was made and the refusal from before are never shown together').toEqual(['status', []])
  await vi.waitFor(() => expect(document.activeElement).toBe(line))
})

test('a form behind a button opens over the page with what the row holds in its field; a name that was wrong is said beside the button, which stays; a failure is said as unsure and nothing is thrown', async () => {
  const act = vi.fn<Act>(async () => ({ refused: 'invalid', fields: ['name'], typed: { name: '   ' } }))
  render(
    <Said>
      <Write act={act} send={{ do: 'renameCategory', category: 'thu-cong' }} fields={[{ name: 'name', label: 'Tên danh mục', defaultValue: 'Thủ công' }]} submit="Lưu tên mới" ask={{ open: 'Đổi tên', title: 'Đổi tên danh mục', close: 'Đóng' }} wrong={{ name: words.admin.categories.nameWrong }} {...text} />
    </Said>,
  )
  fireEvent.click(screen.getByRole('button', { name: 'Đổi tên' }))
  const name = screen.getByLabelText<HTMLInputElement>('Tên danh mục')
  expect(name.value).toBe('Thủ công')
  fireEvent.change(name, { target: { value: '   ' } })
  fireEvent.click(screen.getByRole('button', { name: 'Lưu tên mới' }))
  expect((await screen.findByRole('alert')).textContent).toBe(words.admin.categories.nameWrong)
  expect(sentTo(act)).toEqual({ do: 'renameCategory', category: 'thu-cong', name: '   ' })
  expect(screen.getByRole('button', { name: 'Đổi tên' })).toBeTruthy()
  act.mockRejectedValue(new Error('the connection dropped'))
  fireEvent.click(screen.getByRole('button', { name: 'Đổi tên' }))
  fireEvent.click(screen.getByRole('button', { name: 'Lưu tên mới', hidden: true }))
  await vi.waitFor(() => expect(screen.getAllByRole('alert').map((line) => line.textContent)).toEqual([words.admin.said.unsure]))
})
