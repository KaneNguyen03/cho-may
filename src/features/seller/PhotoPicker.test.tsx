// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeAll, expect, test } from 'vitest'
import { PhotoPicker } from './PhotoPicker'

beforeAll(() => {
  HTMLDialogElement.prototype.showModal ??= function showModal(this: HTMLDialogElement) {
    this.setAttribute('open', '')
  }
  HTMLDialogElement.prototype.close ??= function close(this: HTMLDialogElement) {
    this.removeAttribute('open')
  }
})
afterEach(cleanup)

const library = ['non-la', 'gio-may', 'gui-may', 'am-tra', 'coc-su'].map((photo) => ({ photo, alt: `Ảnh ${photo}`, src: `/catalog/${photo}-400.webp`, srcSet: `/catalog/${photo}-400.webp 400w` }))
const text = { choose: 'Chọn ảnh từ thư viện', library: 'Thư viện ảnh', chosen: 'Đã chọn {count} trên {most}', cover: 'Ảnh bìa', remove: 'Bỏ ảnh {number}', doneChoosing: 'Xong', noPhoto: 'Chưa chọn ảnh nào.', close: 'Đóng' }
const picker = (most: number, chosen: string[] = [], error?: string) => render(<form><PhotoPicker name="photos" label="Ảnh sản phẩm" hint="Chọn từ 1 đến 4 ảnh." error={error} library={library} chosen={chosen} most={most} text={text} /></form>)
const sent = (form: ParentNode) => [...form.querySelectorAll<HTMLInputElement>('input[type=hidden][name=photos]')].map((input) => input.value)
const inLibrary = (name: string) => within(screen.getByRole('dialog', { hidden: true })).getByRole('button', { name: `Ảnh ${name}`, hidden: true })

test('the form sends the names of the photographs chosen, in the order they were chosen, the first being the cover, and never more than there is room for', () => {
  const { container } = picker(4)
  expect([sent(container), screen.getByText('Chưa chọn ảnh nào.').tagName]).toEqual([[], 'P'])
  for (const name of ['gio-may', 'non-la', 'gui-may', 'am-tra', 'coc-su']) fireEvent.click(inLibrary(name))
  expect(sent(container)).toEqual(['gio-may', 'non-la', 'gui-may', 'am-tra'])
  expect([inLibrary('coc-su').getAttribute('aria-disabled'), inLibrary('coc-su').getAttribute('aria-pressed'), inLibrary('non-la').getAttribute('aria-pressed')]).toEqual(['true', 'false', 'true'])
  expect(screen.getByRole('status', { hidden: true }).textContent).toBe('Đã chọn 4 trên 4')
  expect(screen.getByText('Ảnh bìa').closest('li')?.querySelector('img')?.getAttribute('alt')).toBe('Ảnh gio-may')
  fireEvent.click(screen.getByRole('button', { name: 'Bỏ ảnh 1' }))
  expect(sent(container)).toEqual(['non-la', 'gui-may', 'am-tra'])
  fireEvent.click(inLibrary('coc-su'))
  fireEvent.click(inLibrary('non-la'))
  expect(sent(container)).toEqual(['gui-may', 'am-tra', 'coc-su'])
})

test('with room for one photograph, choosing another replaces it, and choosing it again leaves none', () => {
  const { container } = picker(1, ['non-la'])
  expect([sent(container), screen.queryByText('Ảnh bìa')]).toEqual([['non-la'], null])
  fireEvent.click(inLibrary('gio-may'))
  expect([sent(container), inLibrary('non-la').getAttribute('aria-disabled')]).toEqual([['gio-may'], null])
  fireEvent.click(inLibrary('gio-may'))
  expect(sent(container)).toEqual([])
})

test('a name the library does not list shows no picture, every control is a button that sends no form, and an error is said beside the photographs', () => {
  const { container } = picker(4, ['https://evil.example/x.png', 'non-la'], 'Hãy chọn từ 1 đến 4 ảnh trong thư viện.')
  expect([...container.querySelectorAll('fieldset > ul img')].map((image) => image.getAttribute('src'))).toEqual(['/catalog/non-la-400.webp'])
  expect([...container.querySelectorAll('button')].filter((button) => button.type !== 'button')).toEqual([])
  expect(screen.getByRole('alert').textContent).toBe('Hãy chọn từ 1 đến 4 ảnh trong thư viện.')
  expect([...container.querySelectorAll('button')].filter((button) => !button.classList.contains('tap'))).toEqual([])
})
