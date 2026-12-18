// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'
import { QuantityStepper } from './QuantityStepper'

afterEach(cleanup)

const labels = { quantity: 'Số lượng', decrease: 'Bớt một', increase: 'Thêm một' }
const less = () => screen.getByRole<HTMLButtonElement>('button', { name: 'Bớt một' })
const more = () => screen.getByRole<HTMLButtonElement>('button', { name: 'Thêm một' })
const shown = () => screen.getByRole('status').textContent
const locked = () => [less(), more()].map((button) => button.getAttribute('aria-disabled'))

test('the quantity stepper stays between its bounds and reports each change', () => {
  const onChange = vi.fn()
  render(<QuantityStepper labels={labels} max={3} defaultValue={2} onChange={onChange} />)
  fireEvent.click(more())
  fireEvent.click(more())
  expect([shown(), ...locked()]).toEqual(['3', null, 'true'])
  fireEvent.click(less())
  fireEvent.click(less())
  fireEvent.click(less())
  expect([shown(), ...locked()]).toEqual(['1', 'true', null])
  expect(onChange.mock.calls.flat()).toEqual([3, 2, 1])
})

test('the quantity is spoken when it changes, inside a group named by its label', () => {
  render(<QuantityStepper labels={labels} max={5} />)
  const group = screen.getByRole('group', { name: 'Số lượng' })
  expect(group.contains(screen.getByRole('status'))).toBe(true)
  expect(screen.getByRole('status').tagName).toBe('OUTPUT')
  fireEvent.click(more())
  expect(shown()).toBe('2')
})

test('a button at its bound keeps the focus it has: it is marked unavailable, never disabled', () => {
  render(<QuantityStepper labels={labels} max={2} />)
  more().focus()
  fireEvent.click(more())
  expect([shown(), document.activeElement === more(), more().disabled, ...locked()]).toEqual(['2', true, false, null, 'true'])
})

test('given a value, the stepper shows the server\'s answer and not its own count', () => {
  const onChange = vi.fn()
  const { rerender } = render(<QuantityStepper labels={labels} max={10} value={3} onChange={onChange} />)
  fireEvent.click(more())
  expect([onChange.mock.calls.flat(), shown()]).toEqual([[4], '3'])
  rerender(<QuantityStepper labels={labels} max={10} value={4} onChange={onChange} />)
  expect(shown()).toBe('4')
  rerender(<QuantityStepper labels={labels} max={3} value={4} onChange={onChange} />)
  expect([shown(), ...locked()]).toEqual(['3', null, 'true'])
})

test('a quantity outside its bounds is shown at the bound, also when the most allowed shrinks', () => {
  const { rerender } = render(<QuantityStepper labels={labels} max={5} defaultValue={9} />)
  expect(shown()).toBe('5')
  rerender(<QuantityStepper labels={labels} max={3} defaultValue={9} />)
  expect(shown()).toBe('3')
})

test('with a name, the quantity goes into the form; a disabled stepper sends nothing and takes no press', () => {
  const onChange = vi.fn()
  const { container, rerender } = render(<QuantityStepper labels={labels} max={5} defaultValue={2} name="quantity" />)
  const field = () => container.querySelector<HTMLInputElement>('input[name=quantity]')
  fireEvent.click(more())
  expect([field()?.type, field()?.value, field()?.disabled]).toEqual(['hidden', '3', false])
  rerender(<QuantityStepper labels={labels} max={5} defaultValue={2} name="quantity" disabled onChange={onChange} />)
  fireEvent.click(more())
  fireEvent.click(less())
  expect([field()?.disabled, shown(), onChange.mock.calls.length, ...locked()]).toEqual([true, '3', 0, 'true', 'true'])
  expect(screen.getByRole('group').getAttribute('aria-disabled')).toBe('true')
})
