import { randomInt } from 'node:crypto'
import { expect, test as base, type Page } from '@playwright/test'

export const anAddress = () => `2001:db8:${randomInt(1, 0xffff).toString(16)}::1`

export const test = base.extend({
  extraHTTPHeaders: async ({}, provide) => {
    await provide({ 'x-real-ip': anAddress() })
  },
})

export { expect }

export const hat = { slug: 'non-la-co-dan-tay', name: 'Nón lá cọ đan tay', stock: 40 }
export const camera = { slug: 'may-anh-phim-co-35-mm', name: 'Máy ảnh phim cơ 35 mm' }

export const cartLink = (page: Page) => page.getByRole('navigation', { name: 'Ngôn ngữ, tài khoản và giỏ hàng' }).getByRole('link', { name: /^Giỏ hàng,/ })
export const summary = (page: Page) => page.getByRole('region', { name: 'Tổng thanh toán' })
export const placeOrder = (page: Page) => summary(page).getByRole('button', { name: 'Đặt hàng' })
export const stockLine = (page: Page) => page.getByText(/^Còn \d+ sản phẩm$/).filter({ visible: true })

export async function add(page: Page, slug: string, quantity = 1) {
  await page.goto(`/vi/p/${slug}`)
  for (let more = 1; more < quantity; more++) await page.getByRole('button', { name: 'Thêm một' }).click()
  await page.getByRole('button', { name: 'Thêm vào giỏ' }).click()
  await expect(page.getByText(/Trong giỏ của bạn đã có \d+ món này\./)).toBeVisible()
}

export async function toCheckout(page: Page) {
  await page.goto('/vi/checkout')
  await expect(placeOrder(page)).toBeVisible()
}

export async function placed(page: Page) {
  await page.waitForURL(/\/vi\/checkout\/done\?id=[0-9a-f-]{36}$/)
  await expect(page.getByRole('heading', { level: 1, name: 'Đặt hàng thành công' })).toBeVisible()
}
