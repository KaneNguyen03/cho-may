// @vitest-environment jsdom
import { cleanup, render, screen, within } from '@testing-library/react'
import { afterEach, expect, test } from 'vitest'
import { CheckoutSteps } from './CheckoutSteps'

afterEach(cleanup)

const steps = ['Giỏ hàng', 'Đặt hàng', 'Hoàn tất']

test.each([0, 1, 2])('the checkout steps are one named, ordered list that marks step %i as the current one and the steps before it as done', (current) => {
  render(<CheckoutSteps label="Các bước đặt hàng" steps={steps} current={current} />)
  const list = screen.getByRole('list', { name: 'Các bước đặt hàng' })
  expect(list.tagName).toBe('OL')
  const items = within(list).getAllByRole('listitem')
  expect(items.map((item) => item.textContent)).toEqual(['1Giỏ hàng', '2Đặt hàng', '3Hoàn tất'])
  expect(items.map((item) => item.getAttribute('aria-current'))).toEqual(steps.map((_, index) => (index === current ? 'step' : null)))
  expect(items.map((item) => item.hasAttribute('data-done'))).toEqual(steps.map((_, index) => index < current))
  expect(items.map((item) => item.querySelector('[aria-hidden=true]')?.textContent)).toEqual(['1', '2', '3'])
})
