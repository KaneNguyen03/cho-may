import AxeBuilder from '@axe-core/playwright'
import type { Page } from '@playwright/test'
import { add, applyCode, cancelShown, expect, filter, hat, openOrder, placed, placeOrder, test, toCheckout } from './shop'

test.use({ contextOptions: { reducedMotion: 'reduce' } })

async function serious(page: Page) {
  await expect(page.locator('[aria-busy=true]')).toHaveCount(0)
  await expect(page).toHaveTitle(/Chợ Mây$/)
  const { violations } = await new AxeBuilder({ page }).analyze()
  return violations.filter(({ impact }) => impact === 'serious' || impact === 'critical').map(({ id, nodes }) => `${id}: ${nodes.map((node) => node.target.join(' ')).join(', ')}`)
}

test('an axe scan of the home page, a product, the cart, the checkout with an error on it and the confirmation finds nothing serious', async ({ page }) => {
  await page.goto('/vi')
  expect(await page.evaluate(() => matchMedia('(prefers-reduced-motion: reduce)').matches), 'a colour is never read in the middle of its transition').toBe(true)
  expect(await serious(page), 'home').toEqual([])
  await add(page, hat.slug, 2)
  expect(await serious(page), 'product').toEqual([])
  await add(page, 'phin-ca-phe-inox-kem-ly-thuy-tinh')
  await page.goto('/vi/cart')
  await expect(page.getByRole('link', { name: 'Đặt hàng' })).toBeVisible()
  expect(await serious(page), 'cart').toEqual([])
  await toCheckout(page)
  expect(await serious(page), 'checkout').toEqual([])
  await page.getByRole('textbox', { name: 'Số điện thoại' }).fill('123')
  await placeOrder(page).click()
  await expect(page.getByText('Hãy xem lại các ô được đánh dấu.')).toBeVisible()
  expect(await serious(page), 'checkout with an error').toEqual([])
  await page.getByRole('textbox', { name: 'Số điện thoại' }).fill('0912 345 678')
  await placeOrder(page).click()
  await placed(page)
  expect(await serious(page), 'confirmation').toEqual([])
})

test('an axe scan of the checkout with a code applied and with one refused, the order list, an order, its cancel dialog and the cancelled order finds nothing serious', async ({ page }) => {
  await add(page, hat.slug, 2)
  await add(page, filter)
  await toCheckout(page)
  await applyCode(page, 'HETHAN')
  await expect(page.getByRole('alert').filter({ hasText: 'Mã này đã hết hạn.' })).toBeVisible()
  expect(await serious(page), 'checkout with a refused code').toEqual([])
  await applyCode(page, 'MAY10')
  await expect(page.getByRole('link', { name: 'Bỏ mã' })).toBeVisible()
  expect(await serious(page), 'checkout with a code applied').toEqual([])
  await placeOrder(page).click()
  await placed(page)
  await page.getByRole('link', { name: 'Xem đơn hàng của bạn' }).click()
  await expect(page.getByRole('link', { name: 'Tất cả (2)' })).toBeVisible()
  expect(await serious(page), 'order list').toEqual([])
  await openOrder(page, 'Mây Tre Lá')
  expect(await serious(page), 'order').toEqual([])
  const dialog = await cancelShown(page, 'Mây Tre Lá')
  expect(await serious(page), 'cancel dialog').toEqual([])
  await dialog.getByRole('button', { name: 'Hủy đơn', exact: true }).click()
  await expect(page.getByText('Đơn này đã hủy. Hàng đã trở lại kho.').filter({ visible: true })).toBeVisible()
  expect(await serious(page), 'cancelled order').toEqual([])
})
