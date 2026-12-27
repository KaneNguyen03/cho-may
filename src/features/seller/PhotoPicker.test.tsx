// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeAll, expect, test, vi } from 'vitest'
import words from '../../i18n/vi.json'
import { PhotoPicker, type OwnPhotos } from './PhotoPicker'
import type { Sent } from './sendPhoto'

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

const id = (number: number) => `00000000-0000-4000-8000-00000000000${number}`
const stored = (number: number) => ({ photo: id(number), alt: `Ảnh bạn tải lên, số ${number}`, src: `/api/media/${id(number)}` })
const own = (changes: Partial<OwnPhotos> = {}): OwnPhotos => ({ held: [], left: 6, most: 6, text: words.seller, refused: words.seller.uploadRefused, ...changes })
function uploading(theirs: OwnPhotos, chosen: string[] = [], answers: Sent[] = []) {
  const send = vi.fn(async () => answers.shift() ?? { refused: 'unavailable' })
  const { container } = render(<form><PhotoPicker name="photos" label="Ảnh sản phẩm" hint="Chọn từ 1 đến 4 ảnh." library={library} chosen={chosen} most={4} text={text} own={theirs} send={send} /></form>)
  const choose = () => fireEvent.change(container.querySelector('input[type=file]') ?? container, { target: { files: [new File(['x'], 'ảnh <b>của</b> tôi.jpg')] } })
  return { container, send, choose, button: () => screen.getByRole<HTMLButtonElement>('button', { name: 'Tải ảnh của bạn lên' }) }
}

test('without the upload there is the library and nothing else: no button to upload, no field for a file', () => {
  const { container } = picker(4)
  expect([screen.queryByRole('button', { name: 'Tải ảnh của bạn lên' }), container.querySelector('input[type=file]')]).toEqual([null, null])
})

test('a photograph that is uploaded is chosen at once, shown from the address the server gave, sent by its id, listed first in the library, and takes one of the uploads left', async () => {
  const { container, send, choose, button } = uploading(own({ held: [stored(1)], left: 5 }), ['non-la'], [{ upload: id(2), src: `/api/media/${id(2)}` }])
  expect(screen.getByText('Ảnh JPEG, PNG hoặc WebP. Chỉ bạn thấy ảnh này, trong bản demo của bạn. Còn 5 lượt tải.').tagName).toBe('P')
  choose()
  expect([screen.getByText('Đang tải ảnh lên…').getAttribute('role'), button().getAttribute('aria-busy')]).toEqual(['status', 'true'])
  expect(await screen.findByText('Đã tải ảnh lên và thêm vào sản phẩm.')).toBeTruthy()
  expect(send).toHaveBeenCalledTimes(1)
  expect(sent(container)).toEqual(['non-la', id(2)])
  expect([...container.querySelectorAll('fieldset > ul img')].map((image) => [image.getAttribute('src'), image.getAttribute('alt')])).toEqual([['/catalog/non-la-400.webp', 'Ảnh non-la'], [`/api/media/${id(2)}`, 'Ảnh bạn tải lên, số 2']])
  expect(within(screen.getByRole('dialog', { hidden: true })).getAllByRole('button', { hidden: true }).slice(1, 4).map((each) => [each.querySelector('img')?.getAttribute('alt'), each.getAttribute('aria-pressed')])).toEqual([['Ảnh bạn tải lên, số 1', 'false'], ['Ảnh bạn tải lên, số 2', 'true'], ['Ảnh non-la', 'true']])
  expect(screen.getByText(/Còn 4 lượt tải\.$/).tagName).toBe('P')
  expect(container.innerHTML).not.toContain('của</b>')
})

test.each([
  ['type', 'Không đọc được tệp này. Hãy chọn ảnh JPEG, PNG hoặc WebP.'],
  ['large', 'Ảnh quá lớn. Hãy chọn ảnh nhỏ hơn.'],
  ['dimensions', 'Ảnh quá lớn. Hãy chọn ảnh nhỏ hơn.'],
  ['script', 'Tệp này không dùng làm ảnh sản phẩm được. Hãy chọn một ảnh chụp khác.'],
  ['a-reason-nobody-wrote', 'Tệp này không dùng làm ảnh sản phẩm được. Hãy chọn một ảnh chụp khác.'],
  ['limit', 'Hôm nay chợ đã nhận đủ ảnh tải lên. Mời bạn chọn ảnh từ thư viện, hoặc thử lại vào ngày mai.'],
  ['role', 'Hãy chọn vai Người bán ở thanh phía trên, tải lại trang rồi thử lại.'],
  ['busy', 'Bạn đã thử tải ảnh quá nhiều lần. Mời bạn chọn ảnh từ thư viện, hoặc thử lại sau một giờ.'],
  ['off', 'Chưa tải được ảnh lên. Mời bạn thử lại.'],
  [undefined, 'Chưa tải được ảnh lên. Mời bạn thử lại.'],
])('an upload refused as %j says why in plain words, as an alert, chooses nothing, and the button is ready again', async (refused, said) => {
  const { container, choose, button } = uploading(own(), ['non-la'], [{ refused }])
  choose()
  expect((await screen.findByRole('alert')).textContent).toBe(said)
  expect([sent(container), button().getAttribute('aria-busy'), button().disabled]).toEqual([['non-la'], null, false])
  expect(screen.getByText(/Còn 6 lượt tải\.$/).tagName).toBe('P')
})

test('with no upload left, or once the server says the sandbox is full, the button is locked and the hint says the library remains', async () => {
  const none = uploading(own({ left: 0 }))
  expect([none.button().disabled, screen.getByText('Bản demo này đã dùng hết 6 lượt tải ảnh. Bạn vẫn chọn được ảnh từ thư viện.').tagName]).toEqual([true, 'P'])
  cleanup()
  const { choose, button } = uploading(own({ left: 2 }), [], [{ refused: 'full' }])
  choose()
  expect((await screen.findByRole('alert')).textContent).toBe('Bản demo này đã dùng hết lượt tải ảnh. Bạn vẫn chọn được ảnh từ thư viện.')
  expect(button().disabled).toBe(true)
})

test('with four photographs chosen there is no room for another, and the hint says to remove one first', () => {
  const { button } = uploading(own(), ['non-la', 'gio-may', 'gui-may', 'am-tra'])
  expect([button().disabled, screen.getByText('Sản phẩm đã đủ 4 ảnh. Bỏ bớt một ảnh để tải ảnh khác lên.').tagName]).toEqual([true, 'P'])
  fireEvent.click(screen.getByRole('button', { name: 'Bỏ ảnh 1' }))
  expect(button().disabled).toBe(false)
})
