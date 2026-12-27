// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'
import words from '../../i18n/vi.json'
import type { AdminState } from './actions'
import { Change } from './Change'
import { Said } from './Said'

afterEach(cleanup)

type Act = (state: AdminState, form: FormData) => Promise<AdminState>
const text = { moving: words.admin.moving, done: words.admin.done, said: words.admin.said }
const sentTo = (act: ReturnType<typeof vi.fn<Act>>) => Object.fromEntries(act.mock.calls[0][1])

test('what a change did is said by a line of the page that takes the focus, also when the row it was pressed in has left the list before the answer came', async () => {
  let answer: (state: AdminState) => void = () => {}
  const act = vi.fn<Act>(() => new Promise((resolve) => (answer = resolve)))
  const list = (rows: number) => (
    <Said>
      <ul>{rows > 0 && <li><Change act={act} send={{ do: 'reactivate', user: 'u-1' }} label="Mở khóa" {...text} /></li>}</ul>
    </Said>
  )
  const { rerender } = render(list(1))
  expect(screen.queryAllByRole('status').map((line) => line.textContent)).toEqual(['', ''])
  fireEvent.click(screen.getByRole('button', { name: 'Mở khóa' }))
  await vi.waitFor(() => expect(act).toHaveBeenCalledOnce())
  expect(sentTo(act)).toEqual({ do: 'reactivate', user: 'u-1' })
  rerender(list(0))
  expect(screen.queryByRole('button', { name: 'Mở khóa' })).toBeNull()
  answer({ done: 'reactivate' })
  const line = await screen.findByText(words.admin.done.reactivate)
  expect(line.getAttribute('role')).toBe('status')
  await vi.waitFor(() => expect(document.activeElement).toBe(line))
})

test('a change that asks for a reason on the page sends it with the fields of its row; a refused reason is said under its field, any other refusal beside the control, and the page\'s line says nothing', async () => {
  const act = vi.fn<Act>(async () => ({ refused: 'reason', typed: { reason: ' ' } }))
  render(
    <Said>
      <Change act={act} send={{ do: 'reject', product: 'gio-coi', seen: 'dấu' }} label="Từ chối" ask={{ reason: 'Lý do từ chối', hint: 'Bắt buộc', confirm: 'Từ chối', longest: 200 }} {...text} />
    </Said>,
  )
  fireEvent.change(screen.getByLabelText('Lý do từ chối'), { target: { value: 'Ảnh mờ' } })
  fireEvent.click(screen.getByRole('button', { name: 'Từ chối' }))
  expect((await screen.findByRole('alert')).textContent).toBe(words.admin.said.reason)
  expect(sentTo(act)).toEqual({ do: 'reject', product: 'gio-coi', seen: 'dấu', reason: 'Ảnh mờ' })
  expect(screen.getByLabelText('Lý do từ chối').getAttribute('aria-invalid')).toBe('true')
  act.mockResolvedValue({ refused: 'changed', typed: { reason: 'Ảnh mờ' } })
  fireEvent.click(screen.getByRole('button', { name: 'Từ chối' }))
  await vi.waitFor(() => expect(screen.getAllByRole('alert').map((line) => line.textContent)).toEqual([words.admin.said.changed]))
  expect(screen.getByLabelText<HTMLTextAreaElement>('Lý do từ chối').value).toBe('Ảnh mờ')
  expect(screen.queryAllByRole('status').map((line) => line.textContent)).toEqual(['', ''])
})
