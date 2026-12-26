import { add, applyCode, camera, cancelShown, expect, filter, hat, openOrder, placed, placeOrder, shown, stockLine, summary, test, toCheckout, toOrders } from './shop'

const folder = process.env.E2E_SHOTS

test.skip(!folder, 'captures are taken only when E2E_SHOTS names the folder to write them to')

test('the screens of the checkout, each at this size', async ({ page }, { project }) => {
  const { width, height } = page.viewportSize() ?? { width: 0, height: 0 }
  const capture = async (screen: string) => {
    await page.evaluate(async () => {
      const loaded = [...document.images].map((image) => {
        image.loading = 'eager'
        return image.decode().catch(() => undefined)
      })
      await Promise.all([document.fonts.ready, ...loaded])
    })
    await page.screenshot({ path: `${folder}/${screen}-${project.name}-${width}x${height}.png`, fullPage: true })
  }
  await add(page, hat.slug, 2)
  await add(page, 'phin-ca-phe-inox-kem-ly-thuy-tinh')
  await page.goto('/vi/cart')
  await expect(page.getByRole('link', { name: 'Đặt hàng' })).toBeVisible()
  await capture('cart')

  await toCheckout(page)
  await capture('checkout')
  await page.getByRole('textbox', { name: 'Số điện thoại' }).fill('123')
  await placeOrder(page).click()
  await expect(page.getByText('Số điện thoại cần 10 hoặc 11 chữ số và bắt đầu bằng số 0.')).toBeVisible()
  await capture('checkout-field-error')
  await page.getByRole('textbox', { name: 'Số điện thoại' }).fill('0912 345 678')
  await placeOrder(page).click()
  await placed(page)
  await capture('confirmation')

  await page.goto(`/vi/p/${hat.slug}`)
  await expect(stockLine(page)).toHaveText(`Còn ${hat.stock - 2} sản phẩm`)
  await capture('product-after-the-order')

  await add(page, camera.slug)
  await toCheckout(page)
  await page.getByRole('radio', { name: 'Ví demo' }).check()
  await placeOrder(page).click()
  await expect(summary(page).getByRole('alert')).toBeVisible()
  await capture('checkout-wallet-short')

  await page.goto('/vi/cart')
  await page.getByRole('button', { name: /^Xóa / }).click()
  await page.goto('/vi/checkout')
  await expect(page.getByText('Giỏ hàng của bạn đang trống')).toBeVisible()
  await capture('checkout-empty')
  await page.goto('/vi/checkout/done?id=khong-co')
  await expect(page.getByRole('heading', { level: 1, name: 'Không tìm thấy đơn hàng này' })).toBeVisible()
  await capture('confirmation-not-found')

  await toOrders(page)
  await capture('orders-one')
  await add(page, hat.slug, 2)
  await add(page, filter)
  await add(page, 'xa-phong-thu-cong-dau-dua')
  await toCheckout(page)
  await applyCode(page, 'HETHAN')
  await expect(page.getByRole('alert').filter({ hasText: 'Mã này đã hết hạn.' })).toBeVisible()
  await capture('checkout-code-refused')
  await applyCode(page, 'MAY10')
  await expect(page.getByRole('link', { name: 'Bỏ mã' })).toBeVisible()
  await page.getByRole('radio', { name: 'Ví demo' }).check()
  await capture('checkout-code-applied')
  await placeOrder(page).click()
  await placed(page)
  await capture('confirmation-with-a-code')
  await toOrders(page)
  await capture('orders')
  await openOrder(page, 'Mây Tre Lá')
  await capture('order')
  await cancelShown(page, 'Mây Tre Lá')
  await page.screenshot({ path: `${folder}/order-cancel-dialog-${project.name}-${width}x${height}.png` })
  await page.getByRole('dialog').getByRole('button', { name: 'Hủy đơn', exact: true }).click()
  await expect(shown(page, 'Đơn này đã hủy. Hàng đã trở lại kho.')).toBeVisible()
  await capture('order-cancelled')
  await page.goto('/vi/orders?status=cancelled')
  await expect(page.getByRole('link', { name: 'Đã hủy (1)' })).toBeVisible()
  await capture('orders-cancelled')
})
