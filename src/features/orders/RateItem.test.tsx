// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeAll, expect, test, vi } from 'vitest'
import words from '../../i18n/vi.json'
import { Said } from '../admin/Said'
import type { RateState } from './actions'
import { RateItem } from './RateItem'

beforeAll(() => {
  HTMLDialogElement.prototype.close ??= function close(this: HTMLDialogElement) {
    this.removeAttribute('open')
  }
})
afterEach(cleanup)

type Act = (state: RateState, form: FormData) => Promise<RateState>
const text = { rate: 'Viết đánh giá', named: 'cho Nón lá', title: 'Đánh giá món này', stars: 'Số sao', words: 'Nhận xét', wordsHint: 'Không bắt buộc', send: 'Gửi đánh giá', sending: 'Đang gửi…', close: 'Đóng', done: 'Đã lưu đánh giá của bạn cho Nón lá.' }
const stars = ['1 sao', '2 sao', '3 sao', '4 sao', '5 sao']
const line = (act: Act, rated: boolean) => (
  <Said>
    <ul>
      <li>{rated ? <p>Bạn đã chấm 4 trên 5 sao</p> : <RateItem act={act} item="item-1" name="Nón lá" longestReview={500} text={text} stars={stars} said={words.orders.rateSaid} />}</li>
    </ul>
  </Said>
)

test('a rating that was kept is said by a line that takes the focus, though the form it was sent from has left the page; one that was refused says why beside the form and announces nothing else', async () => {
  const act = vi.fn<Act>(async () => ({ refused: 'early', typed: { rating: '4', body: 'Đẹp' } }))
  const { rerender, container } = render(line(act, false))
  const send = () => fireEvent.submit(container.querySelector('form:not([method])') as HTMLFormElement)
  send()
  expect((await screen.findByRole('alert')).textContent).toBe(words.orders.rateSaid.early)
  expect(screen.queryByText(text.done)).toBeNull()
  act.mockResolvedValue({})
  send()
  await vi.waitFor(() => expect(act).toHaveBeenCalledTimes(2))
  expect(Object.fromEntries(act.mock.calls[1][1])).toMatchObject({ item: 'item-1' })
  rerender(line(act, true))
  const said = await screen.findByText(text.done)
  expect([said.getAttribute('role'), container.querySelector('form')]).toEqual(['status', null])
  await vi.waitFor(() => expect(document.activeElement).toBe(said))
})
