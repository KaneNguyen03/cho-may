import AxeBuilder from '@axe-core/playwright'
import type { Page } from '@playwright/test'
import { add, expect, hat, placed, placeOrder, test, toCheckout } from './shop'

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
