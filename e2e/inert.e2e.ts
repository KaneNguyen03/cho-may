import { inertOrigin, madeUpSecrets } from '../playwright.config'
import { asSeller, enter, expect, test } from './shop'

test.use({ baseURL: inertOrigin })

test('on a server where neither sharp nor the Blob SDK can be loaded, and uploads are off as on the live site, the demo bar, "Làm lại từ đầu" and the daily clean-up work; the upload address is not there and the form shows the library alone', async ({ page, request }) => {
  await asSeller(page, '/products/new', 'Thêm sản phẩm')
  await expect(page.getByRole('button', { name: 'Chọn ảnh từ thư viện' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Tải ảnh của bạn lên' })).toHaveCount(0)
  await expect(page.locator('main form input[type=file]')).toHaveCount(0)
  await expect(page.getByText('Chọn từ 1 đến 4 ảnh trong thư viện. Ảnh đầu tiên là ảnh bìa.').filter({ visible: true })).toBeVisible()

  const posted = await page.request.post('/api/upload', { headers: { origin: inertOrigin }, data: Buffer.from('x') })
  expect([posted.status(), await posted.text()]).toEqual([404, ''])
  expect((await page.request.get('/api/media/00000000-0000-4000-8000-000000000000')).status()).toBe(404)

  const cleaned = await request.get('/api/cron/cleanup', { headers: { authorization: `Bearer ${madeUpSecrets.CRON_SECRET}` } })
  expect([cleaned.status(), await cleaned.json()]).toMatchObject([200, { files: 0, orphans: 0 }])

  const bar = page.getByRole('complementary', { name: 'Bản demo' })
  await bar.getByRole('button', { name: 'Làm lại từ đầu' }).click()
  await expect(bar.getByRole('button', { name: 'Làm lại từ đầu' })).toHaveCount(0)
  await enter(page, 'Người mua')
  await expect(bar.getByRole('button', { name: 'Làm lại từ đầu' })).toBeVisible()
})
