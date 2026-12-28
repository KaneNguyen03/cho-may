import { add, anAddress, enter, expect, hat, hydrated, hydratedInTheShownPage, placed, placeOrder, settled, shown, stockLine, test, toCheckout, toOrders, toSeller } from './shop'
import type { Page } from '@playwright/test'

const buyerName = 'Trần Thị Mây'
const whatNext = (page: Page) => page.getByRole('region', { name: 'Việc cần làm' })
const timeline = (page: Page) => page.getByRole('list', { name: 'Tiến trình đơn hàng' }).getByRole('listitem')
const seededInTheShop = 11

async function order(page: Page, payment: 'Thanh toán khi nhận hàng' | 'Ví demo' = 'Thanh toán khi nhận hàng') {
  await add(page, hat.slug, 2)
  await toCheckout(page)
  await page.getByRole('textbox', { name: 'Người nhận' }).fill(buyerName)
  await page.getByRole('radio', { name: payment }).check()
  await placeOrder(page).click()
  await placed(page)
}

async function as(page: Page, role: 'Người mua' | 'Người bán') {
  await page.goto('/vi/credits')
  await hydrated(page, 'aside form')
  const pressed = await page.getByRole('complementary', { name: 'Bản demo' }).getByRole('button', { name: role, exact: true }).getAttribute('aria-pressed')
  if (pressed !== 'true') await enter(page, role)
}

async function openAsSeller(page: Page) {
  await as(page, 'Người bán')
  await toSeller(page, '/orders', 'Đơn hàng của gian hàng')
  await page.getByRole('link', { name: new RegExp(`^Xem đơn của ${buyerName}`) }).first().click()
  await expect(page.getByRole('heading', { level: 2, name: `Đơn của ${buyerName}` })).toBeVisible()
  await settled(page)
  await hydratedInTheShownPage(page, 'form')
}

async function openAsBuyer(page: Page) {
  await as(page, 'Người mua')
  await toOrders(page)
  await page.getByRole('link', { name: /^Xem đơn Mây Tre Lá/ }).first().click()
  await expect(page.getByRole('heading', { level: 1, name: 'Đơn từ Mây Tre Lá' })).toBeVisible()
  await settled(page)
}

async function move(page: Page, button: string, said: string, badge: string) {
  await whatNext(page).getByRole('button', { name: button }).click()
  await expect(whatNext(page).getByRole('status')).toHaveText(said)
  await expect(whatNext(page).locator('p[tabindex="-1"]')).toBeFocused()
  await expect(page.locator('main').filter({ visible: true }).getByText(badge, { exact: true }).first()).toBeVisible()
}

test('a buyer orders, the seller confirms, ships and delivers, the buyer\'s timeline moves with each step, the buyer rates what arrived, and the product page shows the rating', async ({ page }) => {
  await order(page)
  await as(page, 'Người bán')
  await toSeller(page)
  await expect(page.getByRole('link', { name: '3 Chờ xác nhận' })).toHaveAttribute('href', '/vi/seller/orders?status=pending')
  await toSeller(page, '/orders', 'Đơn hàng của gian hàng')
  await expect(page.getByRole('link', { name: `Tất cả (${seededInTheShop + 1})` })).toHaveAttribute('aria-current', 'page')
  await expect(page.getByRole('table', { name: 'Đơn hàng của gian hàng' }).getByRole('row').nth(1)).toContainText(`${hat.name}Người nhận: ${buyerName} · Hà Nội`)
  await page.getByRole('link', { name: 'Chờ xác nhận (3)' }).click()
  await expect(page.getByRole('link', { name: /^Xem đơn của / })).toHaveCount(3)

  await openAsSeller(page)
  await expect(page.getByRole('region', { name: 'Giao đến' })).toContainText('Thu 190.000 ₫ tiền mặt khi giao hàng.')
  await move(page, 'Xác nhận đơn', 'Đã xác nhận đơn.', 'Đã xác nhận')
  await move(page, 'Đánh dấu đã gửi hàng', 'Đã đánh dấu đơn đang giao.', 'Đang giao')
  await expect(whatNext(page).getByRole('button', { name: 'Hủy đơn này' })).toHaveCount(0)

  await openAsBuyer(page)
  await expect(timeline(page)).toHaveText([/^Đã đặt hàng/, /^Người bán xác nhận\d/, /^Đang giao hàng\d/, 'Đã giao hàng'])
  await expect(timeline(page).nth(2)).toHaveAttribute('aria-current', 'step')
  await expect(shown(page, 'Đơn đang giao hoặc đã giao nên không hủy được nữa.')).toBeVisible()
  await expect(page.getByRole('region', { name: 'Đánh giá của bạn' })).toHaveCount(0)

  await openAsSeller(page)
  await move(page, 'Đánh dấu đã giao', 'Đã đánh dấu đơn đã giao.', 'Đã giao')
  await expect(page.getByRole('region', { name: 'Giao đến' })).toContainText('Đã thu 190.000 ₫ tiền mặt khi giao hàng.')
  await expect(whatNext(page).getByRole('button')).toHaveCount(0)

  await openAsBuyer(page)
  await expect(timeline(page).nth(3)).toHaveAttribute('aria-current', 'step')
  await expect(page.locator('main').filter({ visible: true }).getByText('Đã thanh toán', { exact: true })).toBeVisible()
  await expect(page.getByRole('region', { name: 'Giao đến' })).toContainText('Đã trả 190.000 ₫ bằng tiền mặt khi nhận hàng.')
  const ratings = page.getByRole('region', { name: 'Đánh giá của bạn' })
  await hydrated(page, 'main button[aria-haspopup=dialog]')
  await ratings.getByRole('button', { name: `Viết đánh giá cho ${hat.name}` }).click()
  const form = page.getByRole('dialog', { name: 'Đánh giá món này' })
  await form.getByRole('radio', { name: '4 sao' }).check()
  const words = 'Nón đan đều tay, <b>đội vừa</b>. Giao hơi chậm.'
  await form.getByRole('textbox', { name: 'Nhận xét (không bắt buộc)' }).fill(words)
  await form.getByRole('button', { name: 'Gửi đánh giá' }).click()
  await expect(ratings.getByRole('img', { name: 'Bạn đã chấm 4 trên 5 sao' })).toBeVisible()
  await expect(ratings).toContainText(words)
  await expect(ratings.getByRole('button')).toHaveCount(0)

  await page.goto(`/vi/p/${hat.slug}`)
  await settled(page)
  const said = page.getByRole('region', { name: 'Đánh giá' }).filter({ visible: true })
  await expect(said).toContainText('6 đánh giá')
  await expect(said.getByRole('listitem').first()).toContainText(`Người mua thử${words}`)
  await expect(said.locator('b')).toHaveCount(0)
  await expect(said.getByRole('navigation', { name: 'Các trang đánh giá' })).toContainText('Trang 1 / 2')
  await said.getByRole('link', { name: 'Trang sau →' }).click()
  await expect(page).toHaveURL(new RegExp(`/vi/p/${hat.slug}\\?reviews=2#danh-gia$`))
  await expect(page.getByRole('region', { name: 'Đánh giá' }).filter({ visible: true }).getByRole('listitem')).toHaveCount(1)
})

test('a seller cancels an order with a reason: the buyer reads the reason as plain text, the stock and the wallet come back, and the cancelled order offers no move', async ({ page }) => {
  await order(page, 'Ví demo')
  await openAsSeller(page)
  await expect(page.getByRole('region', { name: 'Giao đến' })).toContainText('Người mua đã trả 190.000 ₫ bằng ví demo.')
  await whatNext(page).getByRole('button', { name: 'Hủy đơn này' }).click()
  const dialog = page.getByRole('dialog', { name: `Hủy đơn của ${buyerName}?` })
  await dialog.getByRole('button', { name: 'Hủy đơn', exact: true }).click()
  await expect(dialog).toBeVisible()
  const reason = '<b>Hết hàng</b> ở xưởng, xin lỗi bạn.'
  await dialog.getByRole('textbox', { name: 'Lý do hủy' }).fill(`  ${reason}\n`)
  await dialog.getByRole('button', { name: 'Hủy đơn', exact: true }).click()
  await expect(whatNext(page).getByRole('status')).toHaveText('Đã hủy đơn. Hàng đã trở lại kho.')
  await expect(whatNext(page).locator('p[tabindex="-1"]')).toBeFocused()
  await expect(shown(page, `Lý do hủy: ${reason}`)).toBeVisible()
  await expect(page.getByRole('region', { name: 'Giao đến' })).toContainText('Đã hoàn 190.000 ₫ vào ví demo của người mua.')
  await expect(whatNext(page).getByRole('button')).toHaveCount(0)
  await expect(page.locator('main b')).toHaveCount(0)

  await openAsBuyer(page)
  await expect(shown(page, `Đơn này đã hủy. Hàng đã trở lại kho. Lý do người bán đưa ra: ${reason}`)).toBeVisible()
  await expect(timeline(page)).toHaveText([/^Đã đặt hàng/, /^Đã hủy.*Người bán đã hủy đơn này\.$/])
  await expect(page.getByRole('region', { name: 'Giao đến' })).toContainText('Đã hoàn 190.000 ₫ vào ví demo. Ví đang có 2.000.000 ₫.')
  await page.goto(`/vi/p/${hat.slug}`)
  await expect(stockLine(page)).toHaveText(`Còn ${hat.stock} sản phẩm`)
})

test('an order of a shop is shown to its seller only, and no address typed by hand breaks the seller\'s orders or the ratings of a product', async ({ page, browser, baseURL }) => {
  await order(page)
  await openAsSeller(page)
  const detail = new URL(page.url()).pathname + new URL(page.url()).search
  const missing = 'Không tìm thấy đơn hàng này'
  const stranger = await browser.newContext({ baseURL, extraHTTPHeaders: { 'x-real-ip': anAddress() } })
  await as(await stranger.newPage(), 'Người bán')
  const elsewhere = await stranger.request.get(detail)
  expect([elsewhere.status(), (await elsewhere.text()).includes(missing), (await elsewhere.text()).includes(buyerName)]).toEqual([200, true, false])
  const id = detail.slice(detail.indexOf('?'))
  for (const search of ['', '?id=', '?id=khong-co', '?id=00000000-0000-4000-8000-000000000000', '?id=a&id=b', '?id[]=1', `?id=${encodeURIComponent("' or 1=1 --")}`, `?id=${'x'.repeat(4000)}`, '?id=%00', `${id}0`, `${id}&id=x`]) {
    const answer = await page.request.get(`/vi/seller/orders/detail${search}`)
    const text = await answer.text()
    expect([answer.status(), text.includes(missing), text.includes('__next_error__'), text.includes(buyerName)], search.slice(0, 60)).toEqual([200, true, false, false])
  }
  const hostile = ['status=x', 'status[]=pending', 'status=pending&status=cancelled', `status=${encodeURIComponent("pending' or 1=1 --")}`, 'page=0', 'page=-1', 'page=1e9', 'page=abc', `page=${'9'.repeat(400)}`, 'page=%00', 'page[]=2&page[]=3', 'status=cancelled&page=77', `status=${encodeURIComponent('<script>alert(1)</script>')}`]
  for (const search of hostile) {
    const answer = await page.request.get(`/vi/seller/orders?${search}`)
    const text = await answer.text()
    expect([answer.status(), text.includes(`Tất cả (${seededInTheShop + 1})`), text.includes('__next_error__'), text.includes('<script>alert(1)')], search.slice(0, 60)).toEqual([200, true, false, false])
  }
  for (const search of ['reviews=0', 'reviews=-1', 'reviews=abc', 'reviews=1e9', `reviews=${'9'.repeat(400)}`, 'reviews=%00', 'reviews[]=2', 'reviews=2&reviews=3', `reviews=${encodeURIComponent("2' or 1=1 --")}`, 'reviews=77']) {
    for (const asking of [page.request, stranger.request]) {
      const answer = await asking.get(`/vi/p/${hat.slug}?${search}`)
      const text = await answer.text()
      expect([answer.status(), text.includes('5 đánh giá'), text.includes('__next_error__')], search.slice(0, 60)).toEqual([200, true, false])
    }
  }
  await as(page, 'Người mua')
  await page.goto(detail)
  await settled(page)
  await expect(shown(page, 'Phần này chỉ mở cho người bán. Bạn có thể xin mở gian hàng ở trang tổng quan.')).toBeVisible()
  await expect(shown(page, buyerName)).toHaveCount(0)
  await stranger.close()
})
