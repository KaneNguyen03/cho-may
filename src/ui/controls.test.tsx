// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'
import { Button, ButtonLink } from './Button'
import { Checkbox, Radio } from './Choice'
import { Field, Select } from './Field'

afterEach(cleanup)

test.each(['primary', 'quiet', 'danger'] as const)('a %s button is locked while disabled or pending', (variant) => {
  render(
    <>
      <Button variant={variant}>Mua</Button>
      <Button variant={variant} disabled>
        Khóa
      </Button>
      <Button variant={variant} pending>
        Chờ
      </Button>
    </>,
  )
  const buttons = screen.getAllByRole<HTMLButtonElement>('button')
  expect(buttons.map((button) => button.disabled)).toEqual([false, true, false])
  expect(buttons.map((button) => button.getAttribute('aria-disabled'))).toEqual([null, null, 'true'])
  expect(buttons.map((button) => button.getAttribute('aria-busy'))).toEqual([null, null, 'true'])
  expect(buttons.map((button) => button.type)).toEqual(['button', 'button', 'button'])
})

test('a pending button keeps the focus it has and ignores a press, also as the submit of a form', () => {
  const onClick = vi.fn()
  const onSubmit = vi.fn()
  render(
    <form onSubmit={onSubmit}>
      <Button type="submit" pending onClick={onClick}>
        Đang gửi…
      </Button>
    </form>,
  )
  const button = screen.getByRole('button')
  button.focus()
  fireEvent.click(button)
  expect([document.activeElement === button, onClick.mock.calls.length, onSubmit.mock.calls.length]).toEqual([true, 0, 0])
})

test('the three button variants look different, and a button link is a link with the same look', () => {
  render(
    <>
      <Button>Mua</Button>
      <Button variant="quiet">Xem</Button>
      <Button variant="danger">Hủy</Button>
      <ButtonLink href="/cho">Dạo chợ</ButtonLink>
    </>,
  )
  const looks = screen.getAllByRole('button').map((button) => button.className)
  expect(new Set(looks).size).toBe(3)
  const link = screen.getByRole('link', { name: 'Dạo chợ' })
  expect([link.getAttribute('href'), link.className]).toEqual(['/cho', looks[0]])
})

test.each([
  ['field', Field],
  ['select', Select],
])('a %s is named by its label and described by its error and its hint', (_, Control) => {
  render(
    <>
      <Control label="Tên" hint="Như trên căn cước" />
      <Control label="Email" error="Email chưa đúng" hint="Dùng để đăng nhập" />
      <Control label="Mã" disabled />
    </>,
  )
  const control = (label: string) => screen.getByLabelText<HTMLInputElement | HTMLSelectElement>(label)
  const notes = (label: string) =>
    (control(label).getAttribute('aria-describedby')?.split(' ') ?? []).map((id) => document.getElementById(id)?.textContent)
  expect([notes('Tên'), notes('Email'), notes('Mã')]).toEqual([
    ['Như trên căn cước'],
    ['Email chưa đúng', 'Dùng để đăng nhập'],
    [],
  ])
  expect(['Tên', 'Email', 'Mã'].map((label) => control(label).getAttribute('aria-invalid'))).toEqual([null, 'true', null])
  expect(['Tên', 'Email', 'Mã'].map((label) => control(label).disabled)).toEqual([false, false, true])
})

test('a checkbox and a radio are named by their label and follow a click on it', () => {
  render(
    <>
      <Checkbox label="Lưu địa chỉ" />
      <Checkbox label="Hết lượt" disabled />
      <Radio label="Tiền mặt" name="pay" defaultChecked />
      <Radio label="Ví demo" name="pay" />
    </>,
  )
  fireEvent.click(screen.getByText('Lưu địa chỉ'))
  fireEvent.click(screen.getByText('Ví demo'))
  const checked = (role: string, name: string) => screen.getByRole<HTMLInputElement>(role, { name }).checked
  expect(checked('checkbox', 'Lưu địa chỉ')).toBe(true)
  expect([checked('radio', 'Tiền mặt'), checked('radio', 'Ví demo')]).toEqual([false, true])
  expect(screen.getByRole<HTMLInputElement>('checkbox', { name: 'Hết lượt' }).disabled).toBe(true)
})

