// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'
import { Upload, type UploadState } from './Upload'

afterEach(cleanup)

const words = { label: 'Tải ảnh của bạn lên', sending: 'Đang tải ảnh lên…', hint: 'Ảnh JPEG, PNG hoặc WebP.', accept: 'image/jpeg,image/png,image/webp' }
const shown = (state: UploadState, locked = false, onFile = vi.fn()) => ({ onFile, ...render(<Upload {...words} state={state} locked={locked} onFile={onFile} />) })
const lines = () => [screen.getByRole('status').textContent, screen.getByRole('alert').textContent]
const button = () => screen.getByRole<HTMLButtonElement>('button', { name: 'Tải ảnh của bạn lên' })
const choose = (container: HTMLElement, name: string) => {
  const input = container.querySelector<HTMLInputElement>('input[type=file]')
  const file = new File(['x'], name, { type: 'image/jpeg' })
  if (input) fireEvent.change(input, { target: { files: [file] } })
  return file
}

test('waiting for a file it shows its button and its hint, says nothing yet, and hides the field a browser would draw', () => {
  const { container } = shown({ is: 'idle' })
  expect([button().type, button().classList.contains('tap'), button().getAttribute('aria-busy'), button().disabled]).toEqual(['button', true, null, false])
  expect(lines()).toEqual(['', ''])
  expect(screen.getByText('Ảnh JPEG, PNG hoặc WebP.').tagName).toBe('P')
  const input = container.querySelector<HTMLInputElement>('input[type=file]')
  expect([input?.hidden, input?.accept, input?.name, input?.multiple]).toEqual([true, 'image/jpeg,image/png,image/webp', '', false])
})

test('a press opens the device\'s chooser, and the file chosen is handed on once; the same file can be chosen again', () => {
  const opened = vi.spyOn(HTMLInputElement.prototype, 'click').mockImplementation(() => undefined)
  const { container, onFile } = shown({ is: 'idle' })
  fireEvent.click(button())
  expect(opened).toHaveBeenCalledTimes(1)
  const file = choose(container, 'ảnh của tôi.jpg')
  expect(onFile.mock.calls).toEqual([[file]])
  expect(container.querySelector<HTMLInputElement>('input[type=file]')?.value).toBe('')
  choose(container, 'ảnh của tôi.jpg')
  expect(onFile).toHaveBeenCalledTimes(2)
  opened.mockRestore()
})

test('while a file is sent the button is busy and opens nothing, and the line under it says so to a screen reader', () => {
  const opened = vi.spyOn(HTMLInputElement.prototype, 'click').mockImplementation(() => undefined)
  shown({ is: 'sending' })
  expect([button().getAttribute('aria-busy'), button().getAttribute('aria-disabled')]).toEqual(['true', 'true'])
  fireEvent.click(button())
  expect(opened).not.toHaveBeenCalled()
  expect(lines()).toEqual(['Đang tải ảnh lên…', ''])
  opened.mockRestore()
})

test('a refusal is said as an alert, in the colour of an error, and the button is ready for another file', () => {
  shown({ is: 'refused', said: 'Không đọc được tệp này. Hãy chọn ảnh JPEG, PNG hoặc WebP.' })
  expect(lines()).toEqual(['', 'Không đọc được tệp này. Hãy chọn ảnh JPEG, PNG hoặc WebP.'])
  expect([screen.getByRole('alert').classList.contains('text-brick'), button().getAttribute('aria-busy'), button().disabled]).toEqual([true, null, false])
})

test('a file that was taken is said as a status, in pine, and nothing is said as an alert', () => {
  shown({ is: 'done', said: 'Đã tải ảnh lên và thêm vào sản phẩm.' })
  expect(lines()).toEqual(['Đã tải ảnh lên và thêm vào sản phẩm.', ''])
  expect(screen.getByRole('status').classList.contains('text-pine')).toBe(true)
})

test('locked, the button cannot be pressed and the hint still says why', () => {
  const opened = vi.spyOn(HTMLInputElement.prototype, 'click').mockImplementation(() => undefined)
  shown({ is: 'idle' }, true)
  fireEvent.click(button())
  expect([button().disabled, opened.mock.calls.length, screen.getByText('Ảnh JPEG, PNG hoặc WebP.').tagName]).toEqual([true, 0, 'P'])
  opened.mockRestore()
})
