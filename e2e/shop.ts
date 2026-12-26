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

export const hydrated = (page: Page, selector: string) =>
  page.waitForFunction((found) => Object.keys(document.querySelector(found) ?? {}).some((key) => key.startsWith('__reactProps$')), selector)

export async function choose(page: Page, quantity: number) {
  await expect(page.locator('main [aria-busy=true]')).toHaveCount(0)
  const chosen = page.getByRole('group', { name: 'Số lượng' }).getByRole('status')
  for (let wanted = 2; wanted <= quantity; wanted++)
    await expect(async () => {
      if ((await chosen.textContent()) !== String(wanted)) await page.getByRole('button', { name: 'Thêm một' }).click()
      await expect(chosen).toHaveText(String(wanted), { timeout: 1_000 })
    }).toPass()
}

export async function add(page: Page, slug: string, quantity = 1, held = quantity) {
  await page.goto(`/vi/p/${slug}`)
  await choose(page, quantity)
  await page.getByRole('button', { name: 'Thêm vào giỏ' }).click()
  await expect(page.getByText(`Trong giỏ của bạn đã có ${held} món này.`).filter({ visible: true })).toBeVisible()
}

export async function toCheckout(page: Page) {
  await page.goto('/vi/checkout')
  await expect(placeOrder(page)).toBeVisible()
  await hydrated(page, 'main form')
}

export async function placed(page: Page) {
  await page.waitForURL(/\/vi\/checkout\/done\?id=[0-9a-f-]{36}$/)
  await expect(page.getByRole('heading', { level: 1, name: 'Đặt hàng thành công' })).toBeVisible()
}

export const filter = 'phin-ca-phe-inox-kem-ly-thuy-tinh'
export const shown = (page: Page, text: string | RegExp) => page.getByText(text).filter({ visible: true })

export async function applyCode(page: Page, code: string) {
  await page.getByRole('textbox', { name: 'Nhập mã' }).fill(code)
  await page.getByRole('button', { name: 'Áp dụng mã' }).click()
}

export async function toOrders(page: Page) {
  await page.goto('/vi/orders')
  await expect(page.getByRole('heading', { level: 1, name: 'Đơn hàng của bạn' })).toBeVisible()
  await expect(page.locator('main [aria-busy=true]')).toHaveCount(0)
}

export async function openOrder(page: Page, shop: string) {
  await page.getByRole('link', { name: new RegExp(`^Xem đơn: ${shop}`) }).first().click()
  await expect(page.getByRole('heading', { level: 1, name: `Đơn từ ${shop}` })).toBeVisible()
  await hydrated(page, 'main button[aria-haspopup=dialog]')
}

export async function cancelShown(page: Page, shop: string) {
  await page.getByRole('button', { name: 'Hủy đơn này' }).click()
  const dialog = page.getByRole('dialog', { name: `Hủy đơn từ ${shop}?` })
  await expect(dialog).toBeVisible()
  return dialog
}
