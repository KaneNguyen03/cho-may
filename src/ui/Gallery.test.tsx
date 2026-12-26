// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, test } from 'vitest'
import { Gallery } from './Gallery'

afterEach(cleanup)

const photos = ['non-la', 'gio-may', 'binh-gom'].map((name, index) => ({
  src: `/catalog/${name}-400.webp`,
  srcSet: `/catalog/${name}-400.webp 400w, /catalog/${name}-800.webp 800w`,
  alt: `Ảnh ${name}`,
  label: `Ảnh ${index + 1}`,
}))
const large = () => document.querySelector('img[fetchpriority]') ?? document.querySelector('img:not([loading])')

test('a gallery of one photograph shows it large, loaded first, with no thumbnails', () => {
  render(<Gallery label="Ảnh sản phẩm" photos={photos.slice(0, 1)} />)
  expect(screen.getByRole('group', { name: 'Ảnh sản phẩm' }).querySelectorAll('img')).toHaveLength(1)
  expect(large()?.getAttribute('alt')).toBe('Ảnh non-la')
  expect(large()?.getAttribute('srcset')).toBe(photos[0].srcSet)
  expect(large()?.hasAttribute('loading')).toBe(false)
  expect(screen.queryByRole('button')).toBeNull()
  expect(render(<Gallery label="Ảnh sản phẩm" photos={[]} />).container.innerHTML).toBe('')
})

test('choosing a thumbnail shows that photograph large and marks its button pressed', () => {
  render(<Gallery label="Ảnh sản phẩm" photos={photos} />)
  const pressed = () => screen.getAllByRole('button').map((button) => button.getAttribute('aria-pressed'))
  expect(pressed()).toEqual(['true', 'false', 'false'])
  fireEvent.click(screen.getByRole('button', { name: 'Ảnh 3' }))
  expect(large()?.getAttribute('alt')).toBe('Ảnh binh-gom')
  expect(pressed()).toEqual(['false', 'false', 'true'])
  expect(screen.getAllByRole('button').every((button) => button.classList.contains('tap'))).toBe(true)
})
