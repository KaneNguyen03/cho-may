// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeAll, expect, test, vi } from 'vitest'
import { Dialog } from './Dialog'
import { StatusBadge } from './StatusBadge'
import { Timeline } from './Timeline'

afterEach(cleanup)

beforeAll(() => {
  Object.assign(HTMLDialogElement.prototype, {
    showModal: vi.fn(function (this: HTMLDialogElement) {
      this.setAttribute('open', '')
    }),
    close: vi.fn(function (this: HTMLDialogElement) {
      this.removeAttribute('open')
    }),
  })
})

test('every order state has a badge of its own colours, and none uses pine and ochre together', () => {
  const states = ['pending', 'confirmed', 'shipping', 'delivered', 'cancelled'] as const
  render(states.map((status) => <StatusBadge key={status} status={status}>{status}</StatusBadge>))
  const colours = states.map((status) => screen.getByText(status).className.split(' ').filter((name) => /^(bg|text|outline)-(?!sm)/.test(name)).join(' '))
  expect(colours).toEqual(['bg-wash text-ink', 'bg-wash text-ink', 'bg-ochre text-ink', 'bg-pine text-on-pine', 'bg-card text-brick outline-[1.5px] outline-brick'])
  expect(colours.filter((names) => names.includes('pine') && names.includes('ochre'))).toEqual([])
})

test('the timeline is a named, ordered list that marks the step the order is at and says a note under a step that has one', () => {
  const steps = [{ label: 'Đã đặt hàng', note: '17:40 26/12/2026', state: 'done' }, { label: 'Người bán xác nhận', state: 'current' }, { label: 'Đang giao hàng', state: 'upcoming' }, { label: 'Đã hủy', state: 'stopped' }] as const
  render(<Timeline label="Tiến trình" steps={[...steps]} />)
  const list = screen.getByRole('list', { name: 'Tiến trình' })
  expect(list.tagName).toBe('OL')
  expect([...list.children].map((step) => [step.textContent, step.getAttribute('aria-current')])).toEqual([['Đã đặt hàng17:40 26/12/2026', null], ['Người bán xác nhận', 'step'], ['Đang giao hàng', null], ['Đã hủy', null]])
  expect([...list.querySelectorAll('[aria-hidden=true] > span:first-child')].map((dot) => dot.className.match(/bg-\w+/)?.[0])).toEqual(['bg-pine', 'bg-ochre', 'bg-paper', 'bg-brick'])
})

test('the dialog is a closed, named dialog until its button opens it; its close button and a form sent inside it close it', () => {
  render(
    <Dialog open="Hủy đơn này" title="Hủy đơn?" close="Đóng" variant="danger">
      <form onSubmit={(event) => event.preventDefault()}>
        <button type="submit">Hủy đơn</button>
      </form>
    </Dialog>,
  )
  const dialog = document.querySelector('dialog')!
  const opener = screen.getByRole('button', { name: 'Hủy đơn này' })
  expect([dialog.hasAttribute('open'), opener.getAttribute('aria-haspopup'), opener.className.includes('bg-brick'), opener.className.includes('tap')]).toEqual([false, 'dialog', true, true])
  fireEvent.click(opener)
  expect([dialog.hasAttribute('open'), screen.getByRole('dialog', { name: 'Hủy đơn?' })]).toEqual([true, dialog])
  fireEvent.click(screen.getByRole('button', { name: 'Đóng' }))
  expect(dialog.hasAttribute('open')).toBe(false)
  fireEvent.click(opener)
  fireEvent.submit(dialog.querySelector('form')!)
  expect(dialog.hasAttribute('open')).toBe(false)
  fireEvent.click(opener)
  fireEvent.pointerDown(dialog)
  fireEvent.click(dialog)
  expect(dialog.hasAttribute('open')).toBe(false)
})

test('a dialog whose action is on its way keeps its button busy and does not open again', () => {
  render(<Dialog open="Hủy đơn này" title="Hủy đơn?" close="Đóng" pending>…</Dialog>)
  const opener = screen.getByRole('button', { name: 'Hủy đơn này' })
  fireEvent.click(opener)
  expect([opener.getAttribute('aria-busy'), document.querySelector('dialog')?.hasAttribute('open')]).toEqual(['true', false])
})

test('a dialog sets its own text to the left, whatever the cell or the column it is opened from sets', () => {
  render(
    <div className="lg:text-right">
      <Dialog open="Xóa" title="Xóa sản phẩm này?" close="Đóng">
        <p>Sản phẩm sẽ bị xóa khỏi gian hàng.</p>
      </Dialog>
    </div>,
  )
  expect(screen.getByRole('dialog', { hidden: true }).className.split(' ')).toContain('text-left')
})
