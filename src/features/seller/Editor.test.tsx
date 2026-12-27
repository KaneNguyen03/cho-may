// @vitest-environment jsdom
import { renderToReadableStream } from 'react-dom/server'
import { afterEach, expect, test, vi } from 'vitest'
import { ProductEditor } from './Editor'

const id = '00000000-0000-4000-8000-000000000001'
const cup = { slug: 'coc-su', title: 'Cốc sứ', description: 'Cốc sứ dày.', category: 'nha-cua', priceVnd: 99_000, dealPriceVnd: null, stock: 12, status: 'active', rejectionReason: null, photos: [id, 'gio-may'] }
const form = { categories: [{ slug: 'nha-cua', nameVi: 'Nhà cửa', nameEn: 'Home' }], room: 3, uploads: [id], uploadsLeft: 4, product: cup }

vi.mock('./mine', () => ({
  mySellerHome: async () => ({ role: 'seller', shop: { slug: 'may-tre-la' }, counts: {}, soldOut: 0 }),
  myProductForm: async () => form,
  pictures: [{ photo: 'gio-may', alt: 'Giỏ mây', src: '/catalog/gio-may-400.webp', srcSet: '/catalog/gio-may-400.webp 400w' }],
}))
vi.mock('./actions', () => ({ sendProduct: async () => ({}) }))
vi.mock('next/navigation', () => ({ unstable_rethrow: () => undefined, usePathname: () => '/vi/seller/products/edit' }))

afterEach(() => void vi.unstubAllEnvs())

async function shown() {
  const stream = await renderToReadableStream(<ProductEditor locale="vi" address={Promise.resolve({ slug: 'coc-su' })} />, { progressiveChunkSize: 1_000_000 })
  await stream.allReady
  return new DOMParser().parseFromString((await new Response(stream).text()).replace(/<!--.*?-->/g, ''), 'text/html').body
}
const buttons = (page: HTMLElement) => [...page.querySelectorAll('form > fieldset > div button, form > fieldset > div + div > button')].map((button) => button.textContent)
const chosen = (page: HTMLElement) => [...page.querySelectorAll('form > fieldset > ul img')].map((image) => image.getAttribute('src'))

test.each([[{ UPLOAD_DIR: undefined }], [{ UPLOADS: 'off', UPLOAD_DIR: 'a-folder' }], [{ UPLOADS: 'off', UPLOAD_DIR: undefined, BLOB_STORE_ID: 'store_made_up' }], [{ UPLOAD_DIR: undefined, BLOB_READ_WRITE_TOKEN: 'a-token-alone-turns-nothing-on' }]])(
  'with %j the form shows only the library: no button to upload, no field for a file, and the words name the library alone; a photograph uploaded before is still shown and still sent',
  async (settings) => {
    for (const [name, value] of Object.entries(settings)) vi.stubEnv(name, value)
    const page = await shown()
    expect(page.textContent).not.toContain('Tải ảnh')
    expect(page.querySelector('input[type=file]')).toBeNull()
    expect(page.textContent).toContain('Chọn từ 1 đến 4 ảnh trong thư viện. Ảnh đầu tiên là ảnh bìa.')
    expect(chosen(page)).toEqual([`/api/media/${id}`, '/catalog/gio-may-400.webp'])
    expect([...page.querySelectorAll<HTMLInputElement>('input[name=photos]')].map((input) => input.value)).toEqual([id, 'gio-may'])
  },
)

test.each([[{ UPLOAD_DIR: 'a-folder' }], [{ UPLOAD_DIR: undefined, BLOB_STORE_ID: 'store_made_up' }]])('with %j the form offers the upload beside the library and says how many are left for the sandbox', async (settings) => {
  for (const [name, value] of Object.entries(settings)) vi.stubEnv(name, value)
  const page = await shown()
  expect(buttons(page)).toContain('Tải ảnh của bạn lên')
  expect(page.querySelector<HTMLInputElement>('input[type=file]')?.accept).toBe('image/jpeg,image/png,image/webp')
  expect(page.textContent).toContain('Ảnh JPEG, PNG hoặc WebP. Chỉ bạn thấy ảnh này, trong bản demo của bạn. Còn 4 lượt tải.')
  expect(page.textContent).toContain('Chọn từ 1 đến 4 ảnh, từ thư viện hoặc ảnh bạn tải lên. Ảnh đầu tiên là ảnh bìa.')
  expect(chosen(page)).toEqual([`/api/media/${id}`, '/catalog/gio-may-400.webp'])
  expect(page.querySelector(`dialog img[src="/api/media/${id}"]`)?.getAttribute('alt')).toBe('Ảnh bạn tải lên, số 1')
})
