// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'
import { Button, ButtonLink } from './Button'
import { Checkbox, Radio } from './Choice'
import { Field, Select } from './Field'
import { QuantityStepper } from './QuantityStepper'

afterEach(cleanup)

const stepper = { quantity: 'Số lượng', decrease: 'Bớt một', increase: 'Thêm một' }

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
  expect(buttons.map((button) => button.disabled)).toEqual([false, true, true])
  expect(buttons.map((button) => button.getAttribute('aria-busy'))).toEqual([null, null, 'true'])
  expect(buttons.map((button) => button.type)).toEqual(['button', 'button', 'button'])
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
])('a %s is named by its label and described by its hint or its error', (_, Control) => {
  render(
    <>
      <Control label="Tên" hint="Như trên căn cước" />
      <Control label="Email" error="Email chưa đúng" hint="Không ai thấy" />
      <Control label="Mã" disabled />
    </>,
  )
  const control = (label: string) => screen.getByLabelText<HTMLInputElement | HTMLSelectElement>(label)
  const note = (label: string) => document.getElementById(control(label).getAttribute('aria-describedby') ?? '')
  expect([note('Tên')?.textContent, note('Email')?.textContent, note('Mã')]).toEqual([
    'Như trên căn cước',
    'Email chưa đúng',
    null,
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

test('the quantity stepper stays between its bounds and reports each change', () => {
  const onChange = vi.fn()
  render(<QuantityStepper labels={stepper} max={3} defaultValue={2} name="quantity" onChange={onChange} />)
  const less = screen.getByRole<HTMLButtonElement>('button', { name: 'Bớt một' })
  const more = screen.getByRole<HTMLButtonElement>('button', { name: 'Thêm một' })
  const quantity = screen.getByLabelText<HTMLInputElement>('Số lượng')
  fireEvent.click(more)
  fireEvent.click(more)
  expect([quantity.value, less.disabled, more.disabled]).toEqual(['3', false, true])
  fireEvent.click(less)
  fireEvent.click(less)
  fireEvent.click(less)
  expect([quantity.value, less.disabled, more.disabled]).toEqual(['1', true, false])
  expect(onChange.mock.calls.flat()).toEqual([3, 2, 1])
  expect(quantity.name).toBe('quantity')
})

test('a quantity above the most allowed is shown as the most, also when the most shrinks, and a disabled stepper locks every control', () => {
  const { rerender } = render(<QuantityStepper labels={stepper} max={5} defaultValue={9} disabled />)
  expect(screen.getByLabelText<HTMLInputElement>('Số lượng').value).toBe('5')
  rerender(<QuantityStepper labels={stepper} max={3} defaultValue={9} disabled />)
  expect(screen.getByLabelText<HTMLInputElement>('Số lượng').value).toBe('3')
  const controls = [...screen.getAllByRole<HTMLButtonElement>('button'), screen.getByLabelText<HTMLInputElement>('Số lượng')]
  expect(controls.map((control) => control.disabled)).toEqual([true, true, true])
})
