// @vitest-environment jsdom
import { cleanup, fireEvent, render } from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'
import { Tabs } from '../../ui/Tabs'
import { CurrentInView } from './CurrentInView'

const box = (left: number) => ({ left }) as DOMRect
const tabs = (current: string) => (
  <CurrentInView>
    <Tabs label="Sắp xếp" tabs={['Mới nhất', 'Bán chạy', 'Giá giảm dần'].map((label) => ({ href: '#', label, current: label === current }))} />
  </CurrentInView>
)

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

test('the strip of tabs is scrolled so that the current tab sits in the middle of it', () => {
  vi.spyOn(HTMLUListElement.prototype, 'getBoundingClientRect').mockReturnValue(box(20))
  vi.spyOn(HTMLAnchorElement.prototype, 'getBoundingClientRect').mockReturnValue(box(420))
  vi.spyOn(HTMLUListElement.prototype, 'clientWidth', 'get').mockReturnValue(350)
  vi.spyOn(HTMLAnchorElement.prototype, 'offsetWidth', 'get').mockReturnValue(110)
  const { container, rerender } = render(tabs('Giá giảm dần'))
  const strip = container.querySelector('ul')!
  expect(strip.scrollLeft).toBe(420 - 20 - (350 - 110) / 2)
  strip.scrollLeft = 0
  rerender(tabs('Bán chạy'))
  expect(strip.scrollLeft).toBe(280)
})

test('a strip with no current tab is left where it is', () => {
  const { container } = render(<CurrentInView>{<Tabs label="Sắp xếp" tabs={[{ href: '#', label: 'Mới nhất' }]} />}</CurrentInView>)
  expect(container.querySelector('ul')?.scrollLeft).toBe(0)
})

test('a strip that is scrolled away from its start says so, so that its tabs fade on that side too; back at its start it says that', () => {
  vi.spyOn(HTMLUListElement.prototype, 'getBoundingClientRect').mockReturnValue(box(20))
  vi.spyOn(HTMLAnchorElement.prototype, 'getBoundingClientRect').mockReturnValue(box(420))
  vi.spyOn(HTMLUListElement.prototype, 'clientWidth', 'get').mockReturnValue(350)
  vi.spyOn(HTMLAnchorElement.prototype, 'offsetWidth', 'get').mockReturnValue(110)
  const strip = render(tabs('Giá giảm dần')).container.querySelector('ul')!
  expect([strip.dataset.scrolled, strip.className.includes('data-[scrolled=true]:mask-l-from-')]).toEqual(['true', true])
  strip.scrollLeft = 0
  fireEvent.scroll(strip)
  expect(strip.dataset.scrolled).toBe('false')
})
