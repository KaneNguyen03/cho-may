import type { Page } from '@playwright/test'
import { add, anAddress, asSeller, camera, cup, enter, expect, hat, hydrated, openEdit, productRow, settled, shown, test, toEdit, toSeller } from './shop'

const shared = /public|s-maxage/
const ofAnotherShop = 'ca-phe-robusta-rang-moc-500-g'
const noError = async (page: Page) => expect(await page.locator('#__next_error__').count()).toBe(0)

async function save(page: Page, said: string | RegExp) {
  await page.getByRole('button', { name: 'Lưu thay đổi' }).click()
  await expect(page.getByText(said).filter({ visible: true })).toBeVisible()
}

test('what a seller changes is on the catalogue pages of their own sandbox at once, and on nobody else\'s: a visitor of another sandbox and one with none get the template, and no page of a sandbox is marked for a shared cache', async ({ page, browser, baseURL }) => {
  const name = `Mây Riêng ${Date.now()}`
  await asSeller(page, '/profile', 'Hồ sơ gian hàng')
  await hydrated(page, 'main form')
  await page.getByRole('textbox', { name: 'Tên gian hàng' }).fill(name)
  await page.getByRole('button', { name: 'Lưu hồ sơ' }).click()
  await expect(page.getByText('Đã lưu hồ sơ gian hàng.')).toBeVisible()
  await toEdit(page, hat.name)
  await page.getByRole('textbox', { name: 'Giá bán (₫)' }).fill('91234')
  await save(page, 'Đã lưu. Giá và số lượng mới có hiệu lực ngay.')

  const stranger = await browser.newContext({ baseURL, extraHTTPHeaders: { 'x-real-ip': anAddress() } })
  await add(await stranger.newPage(), camera.slug)
  const nobody = await browser.newContext({ baseURL })
  const asked = async (path: string, headers: Record<string, string> = {}) => {
    const answers = await Promise.all([page.request, stranger.request, nobody.request].map((each) => each.get(path, { headers })))
    return Promise.all(answers.map(async (answer) => ({ status: answer.status(), cache: answer.headers()['cache-control'] ?? '', text: await answer.text() })))
  }
  const pages: [path: string, own: string][] = [['/vi', '91.234'], ['/vi/c/thu-cong', '91.234'], ['/vi/shop/may-tre-la', name], ['/vi/shop/may-tre-la', '91.234'], [`/vi/p/${hat.slug}`, '91.234'], [`/vi/p/${hat.slug}`, name], ['/vi/search?q=non+la', '91.234'], ['/en/search?q=hat', '91,234']]
  for (let turn = 0; turn < 2; turn++)
    for (const [path, own] of pages) {
      const [mine, another, anonymous] = await asked(path)
      expect([mine, another, anonymous].map(({ status, text }) => [status, text.includes(own)]), `${path}: ${own}`).toEqual([[200, true], [200, false], [200, false]])
      expect([shared.test(mine.cache), shared.test(another.cache)], `${path}: ${mine.cache}`).toEqual([false, false])
      expect([another.text, anonymous.text].map((text) => text.includes('95.000') || text.includes('95,000') || path.includes('/shop/')), `${path}: the template's price`).toEqual([true, true])
      const flights = await asked(path, { rsc: '1' })
      expect(flights.map(({ text }) => text.includes(own)), `${path} as a script fetches it`).toEqual([true, false, false])
      for (const ahead of ['2', '3', '4']) {
        const early = await asked(path, { rsc: '1', 'next-router-prefetch': ahead })
        expect([early[1].text.includes(own), early[2].text.includes(own), shared.test(early[0].cache) && early[0].text.includes(own)], `${path} asked for ahead of a visit (${ahead})`).toEqual([false, false, false])
      }
    }
  await page.goto('/vi')
  await settled(page)
  await expect(shown(page, '91.234 ₫')).toBeVisible()
  const theirs = stranger.pages()[0]
  await theirs.goto('/vi/shop/may-tre-la')
  await settled(theirs)
  await expect(theirs.getByRole('heading', { level: 1, name: 'Mây Tre Lá' })).toBeVisible()
  await expect(shown(theirs, name)).toHaveCount(0)
  await stranger.close()
  await nobody.close()
})

test('a seller reaches the products of their own shop only, by any address or form; a buyer, an admin and nobody reach none; a press from another origin is refused; made-up addresses are pages, never errors', async ({ page, browser, baseURL }) => {
  await asSeller(page, `/products/edit?slug=${ofAnotherShop}`, 'Sửa sản phẩm')
  await expect(page.getByText('Không tìm thấy sản phẩm này')).toBeVisible()
  await openEdit(page, cup.slug)
  await page.locator('main form [name=product]').evaluate((field: HTMLInputElement, slug) => (field.value = slug), ofAnotherShop)
  await page.getByRole('textbox', { name: 'Giá bán (₫)' }).fill('1000')
  await page.getByRole('textbox', { name: 'Giá giảm (₫)' }).fill('')
  await save(page, 'Không tìm thấy sản phẩm hoặc gian hàng này trong bản demo của bạn.')
  await page.goto(`/vi/p/${ofAnotherShop}`)
  await settled(page)
  await expect(shown(page, '119.000 ₫')).toBeVisible()

  await openEdit(page, cup.slug)
  const hostile: [change: () => Promise<unknown>, said: string][] = [
    [() => page.locator('main form [name=photos]').first().evaluate((field: HTMLInputElement) => (field.value = 'https://evil.example/x.png')), 'Hãy chọn từ 1 đến 4 ảnh, từ thư viện hoặc ảnh bạn đã tải lên.'],
    [() => page.locator('main form [name=photos]').first().evaluate((field: HTMLInputElement) => (field.value = '../../etc/passwd')), 'Hãy chọn từ 1 đến 4 ảnh, từ thư viện hoặc ảnh bạn đã tải lên.'],
    [() => page.locator('main form [name=stockSeen]').evaluate((field: HTMLInputElement) => (field.value = "1; drop table products")), 'Số lượng là số nguyên từ 0 đến 9.999.'],
    [() => page.locator('main form select').evaluate((list: HTMLSelectElement) => list.add(new Option('x', "thu-cong' or 1=1 --", true, true))), 'Hãy chọn một danh mục trong danh sách.'],
    [() => page.locator('main form select').evaluate((list: HTMLSelectElement) => list.add(new Option('x', 'khong-co', true, true))), 'Danh mục này không còn. Hãy chọn danh mục khác.'],
    [() => page.locator('main form [name=price]').evaluate((field: HTMLInputElement) => (field.value = '1e9')), 'Giá bán là số nguyên đồng, từ 1 ₫ trở lên.'],
    [() => page.locator('main form [name=stock]').evaluate((field: HTMLInputElement) => (field.value = '-5')), 'Số lượng là số nguyên từ 0 đến 9.999.'],
  ]
  for (const [change, said] of hostile) {
    await page.reload()
    await settled(page)
    await hydrated(page, 'main form')
    await change()
    await page.getByRole('button', { name: 'Lưu thay đổi' }).click()
    await expect(page.getByText(said).filter({ visible: true }).first(), said).toBeVisible()
    expect(new URL(page.url()).pathname).toBe('/vi/seller/products/edit')
    await noError(page)
    expect(await page.locator('img[src^="http"]').count()).toBe(0)
  }

  await toSeller(page, '/products', 'Sản phẩm của gian hàng')
  await hydrated(page, 'main table form')
  await expect(productRow(page, cup.name)).toContainText('69.000 ₫')
  let sent: { url: string; headers: Record<string, string>; body: Buffer } | undefined
  await page.route('**/vi/seller/products**', async (route) => {
    const request = route.request()
    if (request.method() !== 'POST') return route.fallback()
    sent = { url: request.url(), headers: await request.allHeaders(), body: request.postDataBuffer() ?? Buffer.alloc(0) }
    await route.abort()
  })
  await productRow(page, cup.name).getByRole('button', { name: `Ẩn ${cup.name}` }).click()
  await expect(page.getByText(/Chưa nhận được trả lời, nên chưa biết thay đổi đã được lưu hay chưa/)).toBeVisible()
  await page.unroute('**/vi/seller/products**')
  if (!sent) throw new Error('the row sent nothing')
  const { url, body } = sent
  const headers = Object.fromEntries(Object.entries(sent.headers).filter(([header]) => !['content-length', 'cookie'].includes(header)))
  for (const origin of ['https://evil.example', 'null', 'http://127.0.0.1:1']) expect((await page.request.post(url, { headers: { ...headers, origin }, data: body })).status(), origin).toBeGreaterThanOrEqual(400)
  const stranger = await browser.newContext({ baseURL, extraHTTPHeaders: { 'x-real-ip': anAddress() } })
  const theirs = await stranger.newPage()
  await add(theirs, camera.slug)
  const byABuyerElsewhere = await stranger.request.post(url, { headers, data: body })
  expect([byABuyerElsewhere.status(), (await byABuyerElsewhere.text()).includes('"refused":"role"')], 'a buyer of another sandbox sends the seller\'s press').toEqual([200, true])
  const byNobody = await (await browser.newContext({ baseURL })).request.post(url, { headers, data: body })
  expect([byNobody.status(), (await byNobody.text()).includes('"refused":"nobody"')], 'nobody sends the seller\'s press').toEqual([200, true])
  await page.reload()
  await settled(page)
  await expect(productRow(page, cup.name)).toContainText('Đang bán')
  const own = await page.request.post(url, { headers, data: body })
  expect([own.status(), (await own.text()).includes('"done":"hid"')]).toEqual([200, true])
  await page.reload()
  await settled(page)
  await expect(productRow(page, cup.name)).toContainText('Đang ẩn')

  const everySellerPage = ['/vi/seller', '/vi/seller/profile', '/vi/seller/products', '/vi/seller/products/new', `/vi/seller/products/edit?slug=${cup.slug}`]
  for (const [who, said] of [[theirs, 'Phần này chỉ mở cho người bán. Bạn có thể xin mở gian hàng ở trang tổng quan.'], [await (await browser.newContext({ baseURL })).newPage(), 'Chọn vai Người bán ở thanh phía trên để vào gian hàng mẫu.']] as const)
    for (const path of everySellerPage.slice(who === theirs ? 1 : 0)) {
      await who.goto(path)
      await settled(who)
      await expect(who.getByText(said, { exact: false }).filter({ visible: true }), path).toBeVisible()
      await expect(who.getByRole('table')).toHaveCount(0)
      await expect(who.locator('main form')).toHaveCount(0)
    }
  await theirs.goto('/vi/seller')
  await enter(theirs, 'Quản trị')
  for (const path of everySellerPage) {
    await theirs.goto(path)
    await settled(theirs)
    await expect(theirs.getByText('Vai quản trị không bán hàng.', { exact: false }).filter({ visible: true }), path).toBeVisible()
    await expect(theirs.locator('main form')).toHaveCount(0)
  }
  await stranger.close()

  const madeUp = ['/vi/seller/products?status=x', '/vi/seller/products?status[]=active&status[]=pending', `/vi/seller/products?status=${encodeURIComponent("active' or 1=1 --")}`, `/vi/seller/products?done=${encodeURIComponent('<script>alert(1)</script>')}`, '/vi/seller/products?done=created&done=saved', `/vi/seller/products?status=${'a'.repeat(4000)}`, '/vi/seller/products?status=%00', '/vi/seller?x[]=1&next=//evil.example']
  for (const path of madeUp) {
    const answer = await page.request.get(path)
    const text = await answer.text()
    expect([answer.status(), text.includes('Tất cả (12)') || path.startsWith('/vi/seller?'), text.includes('__next_error__'), text.includes('<script>alert(1)')], path.slice(0, 70)).toEqual([200, true, false, false])
  }
  for (const slug of ['', 'khong-co', '../../etc/passwd', "x' or 1=1 --", 'A'.repeat(4000), '%00', `${cup.slug}&slug=${hat.slug}`, `${cup.slug.toUpperCase()}`, '00000000-0000-4000-8000-000400000001']) {
    const answer = await page.request.get(`/vi/seller/products/edit?slug=${slug.startsWith(cup.slug) ? slug : encodeURIComponent(slug)}`)
    const text = await answer.text()
    expect([answer.status(), text.includes('Không tìm thấy sản phẩm này'), text.includes('__next_error__'), text.includes('name="title"')], slug.slice(0, 40)).toEqual([200, true, false, false])
  }
  expect((await page.request.get('/vi/seller/products/edit?slug[]=x')).status()).toBe(200)
  expect((await page.request.get('/fr/seller/products')).status()).toBe(404)
  expect((await page.request.get('/vi/seller/khong-co')).status()).toBe(200)
})

test('what a seller types is shown as text and breaks no page: a mark-up, a word of eighty letters, right-to-left and zero-width marks and emoji, on the shop, a product, the cart, the checkout, the orders, the search and the seller area', async ({ page }) => {
  const alerts: string[] = []
  page.on('dialog', (dialog) => void alerts.push(dialog.message()))
  const markUp = '<img src=x onerror=alert(1)>'
  const wide = 'W'.repeat(40)
  const title = `${'W'.repeat(60)} ${markUp}`.slice(0, 80)
  await add(page, hat.slug)
  await page.goto('/vi/checkout')
  await hydrated(page, 'main form')
  await page.getByRole('region', { name: 'Tổng thanh toán' }).getByRole('button', { name: 'Đặt hàng' }).click()
  await page.waitForURL(/\/vi\/checkout\/done/)
  await add(page, cup.slug)
  await add(page, 'gio-may-dan-co-quai')
  await enter(page, 'Người bán')

  await toSeller(page, '/profile', 'Hồ sơ gian hàng')
  await hydrated(page, 'main form')
  await page.getByRole('textbox', { name: 'Tên gian hàng' }).fill(`${wide}`)
  await page.getByRole('textbox', { name: 'Lời giới thiệu' }).fill(`${markUp} \u202eNGƯỢC\u202c a\u200bb 🎋👨\u200d👩\u200d👧 ${'W'.repeat(200)}`)
  await page.getByRole('button', { name: 'Lưu hồ sơ' }).click()
  await expect(page.getByText('Đã lưu hồ sơ gian hàng.')).toBeVisible()
  await openEdit(page, cup.slug)
  await page.getByRole('textbox', { name: 'Tên sản phẩm' }).fill(title)
  await page.getByRole('textbox', { name: 'Mô tả' }).fill(`${markUp} ${'W'.repeat(400)}`)
  await page.getByRole('button', { name: 'Lưu thay đổi' }).click()
  await expect(productRow(page, 'WWWW')).toContainText('Chờ duyệt')

  const fits = async (path: string, said: string) => {
    await page.goto(path)
    await settled(page)
    await expect(shown(page, said).first(), `${path}: ${said}`).toBeVisible()
    const overflow = await page.evaluate(() => {
      const wider = [...document.querySelectorAll('main *')].filter((each) => each.checkVisibility() && !each.closest('.overflow-x-auto, dialog, .sr-only') && each.getBoundingClientRect().right > document.documentElement.clientWidth + 1)
      return { page: document.documentElement.scrollWidth - document.documentElement.clientWidth, wider: wider.slice(0, 3).map((each) => `${each.tagName}.${String(each.className).slice(0, 60)}`) }
    })
    expect(overflow, path).toEqual({ page: 0, wider: [] })
    expect([await page.locator('img[src="x"]').count(), await page.locator('[onerror]').count(), alerts], path).toEqual([0, 0, []])
  }
  await fits('/vi/seller', wide)
  await fits('/vi/seller/products', title)
  await fits(`/vi/seller/products/edit?slug=${cup.slug}`, 'Sửa sản phẩm')
  await expect(page.getByRole('textbox', { name: 'Mô tả' })).toHaveValue(new RegExp(`^<img src=x onerror=alert\\(1\\)> W{400}$`))
  await enter(page, 'Người mua')
  await fits('/vi/shop/may-tre-la', wide)
  await expect(shown(page, `${markUp} NGƯỢC a b 🎋👨 👩 👧 ${'W'.repeat(200)}`)).toBeVisible()
  await fits('/vi/p/gio-may-dan-co-quai', wide)
  await fits('/vi/cart', title)
  await expect(shown(page, 'Không còn bán')).toBeVisible()
  await expect(shown(page, 'Hãy xóa hoặc giảm các món được đánh dấu, rồi mới đặt hàng được.')).toBeVisible()
  await fits('/vi/checkout', 'Đặt hàng')
  await fits('/vi/orders', wide)
  await page.getByRole('link', { name: /^Xem đơn/ }).first().click()
  await expect(page.getByRole('heading', { level: 1, name: new RegExp(wide) })).toBeVisible()
  await settled(page)
  await fits(page.url().replace(/^https?:\/\/[^/]+/, ''), wide)
  await fits('/vi/search?q=gio+may', 'Giỏ mây đan có quai')
  await fits('/vi/c/thu-cong', 'Thủ công')
  await page.goto(`/vi/cart`)
  await settled(page)
  await page.getByRole('button', { name: /^Xóa W+.* khỏi giỏ$/ }).click()
  await expect(page.getByRole('link', { name: 'Đặt hàng' })).toBeVisible()
  await fits('/vi/checkout', wide)
  await page.getByRole('region', { name: 'Tổng thanh toán' }).getByRole('button', { name: 'Đặt hàng' }).click()
  await page.waitForURL(/\/vi\/checkout\/done/)
  await fits(page.url().replace(/^https?:\/\/[^/]+/, ''), wide)
})
