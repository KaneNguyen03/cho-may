// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'
import vi_ from '../i18n/vi.json'
import { DemoBar, type DemoState } from './DemoBar'

afterEach(cleanup)

const inAnHour = { who: 'Bạn là Người mua thử', signedIn: true, ends: Date.now() + 3_660_000, minutesLeft: 61 }
const bar = (visitor?: Parameters<typeof DemoBar>[0]['visitor'], act = vi.fn(async (): Promise<DemoState> => ({}))) => {
  render(<DemoBar text={vi_.demo} refusals={vi_.refused} act={act} visitor={visitor} />)
  return act
}
const pressed = () => screen.getAllByRole('button').map((button) => [button.textContent, button.getAttribute('aria-pressed')])

test('a visitor without a sandbox is invited and offered the three roles, none of them taken', () => {
  bar()
  expect(screen.getByRole('complementary', { name: 'Bản demo' }).textContent).toContain('Dùng thử ngay')
  expect(screen.getByRole('group', { name: 'Vào chợ với vai' })).toBeTruthy()
  expect(pressed()).toEqual([
    ['Người mua', null],
    ['Người bán', null],
    ['Quản trị', null],
  ])
})

test('a visitor in a role sees who they are, the role taken, the time left, and can sign out or start over', () => {
  bar({ ...inAnHour, role: 'buyer' })
  expect(screen.getByRole('complementary').textContent).toContain('Bạn là Người mua thử')
  expect(screen.getByRole('complementary').textContent).toMatch(/Bản demo tự xóa sau 1 giờ [01] phút/)
  expect(pressed()).toEqual([
    ['Người mua', 'true'],
    ['Người bán', 'false'],
    ['Quản trị', 'false'],
    ['Đăng xuất', null],
    ['Làm lại từ đầu', null],
  ])
})

test('a signed-out visitor of a sandbox holds no role and is not offered to sign out', () => {
  bar({ ...inAnHour, who: 'Bạn chưa đăng nhập', signedIn: false })
  expect(pressed().map(([label]) => label)).toEqual(['Người mua', 'Người bán', 'Quản trị', 'Làm lại từ đầu'])
  expect(pressed().slice(0, 3).map(([, taken]) => taken)).toEqual(['false', 'false', 'false'])
})

test.each([
  ['Người bán', 'seller'],
  ['Làm lại từ đầu', 'start-over'],
  ['Đăng xuất', 'sign-out'],
])('pressing %s sends %s to the server', async (label, sent) => {
  const act = bar({ ...inAnHour, role: 'buyer' })
  fireEvent.click(screen.getByRole('button', { name: label }))
  await vi.waitFor(() => expect(act).toHaveBeenCalled())
  expect((act.mock.calls[0] as unknown as [DemoState, FormData])[1].get('do')).toBe(sent)
})

test.each([
  ['full', 'Bản demo đang đầy. Mời bạn dạo chợ, rồi thử lại sau ít phút.'],
  ['resting', 'Bản demo đang nghỉ, mời bạn quay lại sau.'],
  ['a code the page does not know', 'Chưa làm được việc này. Mời bạn thử lại.'],
])('a refusal of "%s" is said in one line, and the roles stay on offer', async (refused, line) => {
  bar(undefined, vi.fn(async () => ({ refused })))
  fireEvent.click(screen.getByRole('button', { name: 'Người mua' }))
  expect((await screen.findByRole('alert')).textContent).toBe(line)
  expect(screen.getAllByRole('button')).toHaveLength(3)
})

test('every control of the bar is at least 44 px to tap', () => {
  bar({ ...inAnHour, role: 'admin' })
  for (const button of screen.getAllByRole('button')) expect(button.className).toMatch(/\btap\b.*\bmin-h-11\b/)
})
