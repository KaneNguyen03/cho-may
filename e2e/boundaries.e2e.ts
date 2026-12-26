import type { Page } from '@playwright/test'
import { add, anAddress, cancelShown, cartLink, expect, hat, hydrated, openOrder, placed, placeOrder, shown, stockLine, summary, test, toCheckout, toOrders } from './shop'

const missing = 'Không tìm thấy đơn hàng này</h1>'
const shared = /public|s-maxage/

async function thePress(page: Page) {
  let sent: { url: string; headers: Record<string, string>; body: Buffer } | undefined
  await page.route('**/vi/checkout', async (route) => {
    const request = route.request()
    if (request.method() !== 'POST') return route.fallback()
    sent = { url: request.url(), headers: await request.allHeaders(), body: request.postDataBuffer() ?? Buffer.alloc(0) }
    await route.abort()
  })
  await placeOrder(page).click()
  await expect(summary(page).getByRole('alert')).toBeVisible()
  await page.unroute('**/vi/checkout')
  if (!sent) throw new Error('the form sent nothing')
  const { url, body } = sent
  const headers = Object.fromEntries(Object.entries(sent.headers).filter(([name]) => name !== 'content-length'))
  return (origin: string, sent: { type?: string; data: Buffer | string } = { data: body }) =>
    page.request.post(url, { headers: { ...headers, origin, ...(sent.type ? { 'content-type': sent.type } : {}) }, data: sent.data, maxRedirects: 0 })
}

test('the press of the checkout, sent again from another origin with the visitor\'s own cookie, is refused and orders nothing; from the site itself it orders', async ({ page, baseURL }) => {
  await add(page, hat.slug)
  await toCheckout(page)
  const pressFrom = await thePress(page)
  for (const origin of ['https://evil.example', 'null', 'http://127.0.0.1:1']) {
    const forged = await pressFrom(origin)
    expect([forged.status() >= 400, forged.headers()['x-action-redirect']], origin).toEqual([true, undefined])
  }
  const notAForm = await pressFrom(baseURL!, { type: 'text/plain;charset=UTF-8', data: '[{},"recipient=x"]' })
  expect([notAForm.status(), (await notAForm.text()).includes('"refused":"unavailable"')], 'a press that is not a form').toEqual([200, true])
  await page.goto('/vi/cart')
  await expect(cartLink(page)).toHaveAccessibleName('Giỏ hàng, 1 sản phẩm')
  const own = await pressFrom(baseURL!)
  expect([own.status(), own.headers()['x-action-redirect']]).toEqual([200, expect.stringMatching(/^\/vi\/checkout\/done\?id=[0-9a-f-]{36};push$/)])
  await page.goto(`/vi/p/${hat.slug}`)
  await expect(stockLine(page)).toHaveText(`Còn ${hat.stock - 1} sản phẩm`)
})

test('a form changed by hand is refused in words on the page, never by a server error, and orders nothing', async ({ page }) => {
  await add(page, hat.slug)
  await toCheckout(page)
  const set = (name: string, value: string) => page.locator(`main form [name=${name}]`).first().evaluate((field: HTMLInputElement, typed) => (field.value = typed), value)
  const province = (value: string) => page.locator('main form select').evaluate((list: HTMLSelectElement, typed) => list.add(new Option(typed, typed, true, true)), value)
  const hostile: [change: () => Promise<unknown>, said: string][] = [
    [() => set('key', 'khong-phai-ma'), 'Chưa làm được việc này. Mời bạn thử lại.'],
    [() => set('key', "' or 1=1 --"), 'Chưa làm được việc này. Mời bạn thử lại.'],
    [() => set('seen', 'x'.repeat(5000)), 'Giỏ hàng, giá hoặc số hàng còn lại đã thay đổi từ lúc trang này mở ra. Chưa có gì được đặt: hãy xem lại đơn rồi bấm đặt hàng lần nữa.'],
    [() => set('payment', 'the-tin-dung'), 'Chưa làm được việc này. Mời bạn thử lại.'],
    [() => province('Sài Gòn'), 'Hãy xem lại các ô được đánh dấu.'],
    [() => set('recipient', 'x'.repeat(5000)), 'Hãy xem lại các ô được đánh dấu.'],
    [() => set('line', 'ngõ\u0000 Chợ Mây'), 'Hãy xem lại các ô được đánh dấu.'],
    [() => set('phone', '0912 345 678; drop table orders'), 'Hãy xem lại các ô được đánh dấu.'],
  ]
  for (const [change, said] of hostile) {
    await page.reload()
    await expect(placeOrder(page)).toBeVisible()
    await hydrated(page, 'main form')
    await change()
    await placeOrder(page).click()
    await expect(summary(page).getByRole('alert'), said).toHaveText(said)
    expect([new URL(page.url()).pathname, await page.locator('#__next_error__').count()]).toEqual(['/vi/checkout', 0])
  }
  await expect(cartLink(page)).toHaveAccessibleName('Giỏ hàng, 1 sản phẩm')
  await toCheckout(page)
  await placeOrder(page).click()
  await placed(page)
})

test('a confirmation is shown to the visitor who ordered and to nobody else, is never marked for a shared cache, and a made-up id is a page, not an error', async ({ page, browser, baseURL }) => {
  await add(page, hat.slug)
  await toCheckout(page)
  const recipient = `Người Nhận Riêng ${Date.now()}`
  await page.getByRole('textbox', { name: 'Người nhận' }).fill(recipient)
  await placeOrder(page).click()
  await placed(page)
  const confirmation = new URL(page.url()).pathname + new URL(page.url()).search
  await add(page, hat.slug)

  const stranger = await browser.newContext({ baseURL, extraHTTPHeaders: { 'x-real-ip': anAddress() } })
  const theirs = await stranger.newPage()
  await add(theirs, hat.slug)
  const nobody = await browser.newContext({ baseURL })
  const asked = async (path: string, headers: Record<string, string> = {}) => {
    const answers = await Promise.all([page.request, stranger.request, nobody.request].map((each) => each.get(path, { headers })))
    return Promise.all(answers.map(async (answer) => ({ status: answer.status(), cache: answer.headers()['cache-control'] ?? '', text: await answer.text() })))
  }
  for (let turn = 0; turn < 2; turn++) {
    for (const path of [confirmation, '/vi/checkout']) {
      const [mine, another, anonymous] = await asked(path)
      expect([mine, another, anonymous].map(({ status, text }) => [status, text.includes(recipient)]), path).toEqual([[200, true], [200, false], [200, false]])
      expect([/private|no-store/.test(mine.cache), shared.test(mine.cache), shared.test(another.cache)], `${path}: ${mine.cache}`).toEqual([true, false, false])
      const flights = await asked(path, { rsc: '1' })
      expect(flights.map(({ text }) => text.includes(recipient)), `${path} as a script fetches it`).toEqual([true, false, false])
      for (const ahead of ['2', '3', '4']) {
        const [early] = await asked(path, { rsc: '1', 'next-router-prefetch': ahead })
        expect([early.status, shared.test(early.cache), ahead !== '4' && early.text.includes(recipient)], `${path} asked for ahead of a visit (${ahead})`).toEqual([200, false, false])
      }
    }
    const [, another, anonymous] = await asked(confirmation)
    expect([another.text.includes(missing), anonymous.text.includes(missing)]).toEqual([true, true])
  }
  const madeUp = ['', '?id=', '?id=khong-co', '?id=00000000-0000-4000-8000-000000000000', '?id=a&id=b', '?id[]=1', `?id=${encodeURIComponent("' or 1=1 --")}`, `?id=${'x'.repeat(4000)}`, '?id=%00', `${confirmation.slice(confirmation.indexOf('?'))}0`]
  for (const search of madeUp) {
    const [mine] = await asked(`/vi/checkout/done${search}`)
    expect([mine.status, mine.text.includes(missing), mine.text.includes('__next_error__'), mine.text.includes(recipient)], search.slice(0, 60)).toEqual([200, true, false, false])
  }
  for (const path of ['/vi/checkout?x[]=1&id=%00&next=//evil.example', '/en/checkout/done/khong-co', '/vi/checkout/khong-co']) {
    const [mine] = await asked(path)
    expect([mine.status, mine.text.includes('__next_error__')], path).toEqual([200, false])
  }
  expect((await asked('/fr/checkout/done?id=1'))[0].status).toBe(404)
  await stranger.close()
  await nobody.close()
})

test('an order is shown to and cancelled by the visitor who placed it and by nobody else, from this site only; made-up addresses of the order pages and of a code are pages, never errors, and none is marked for a shared cache', async ({ page, browser, baseURL }) => {
  await add(page, hat.slug)
  await toCheckout(page)
  const recipient = `Người Nhận Riêng ${Date.now()}`
  await page.getByRole('textbox', { name: 'Người nhận' }).fill(recipient)
  await placeOrder(page).click()
  await placed(page)
  await toOrders(page)
  await openOrder(page, 'Mây Tre Lá')
  const detail = new URL(page.url()).pathname + new URL(page.url()).search
  await add(page, hat.slug)

  const stranger = await browser.newContext({ baseURL, extraHTTPHeaders: { 'x-real-ip': anAddress() } })
  const theirs = await stranger.newPage()
  await add(theirs, hat.slug)
  const nobody = await browser.newContext({ baseURL })
  const asked = async (path: string, headers: Record<string, string> = {}) => {
    const answers = await Promise.all([page.request, stranger.request, nobody.request].map((each) => each.get(path, { headers })))
    return Promise.all(answers.map(async (answer) => ({ status: answer.status(), cache: answer.headers()['cache-control'] ?? '', text: await answer.text() })))
  }
  for (const [path, own] of [[detail, recipient], ['/vi/orders', 'Xem đơn'], [`/vi/checkout?code=TET7`, recipient], ['/vi/cart', 'Thành tiền'], [`/vi/p/${hat.slug}`, 'Trong giỏ của bạn đã có 1 món này.']] as const) {
    const [mine, another, anonymous] = await asked(path)
    expect([mine, another, anonymous].map(({ status }) => status), path).toEqual([200, 200, 200])
    expect([mine.text.includes(own), anonymous.text.includes(own), another.text.includes(recipient), anonymous.text.includes(recipient)], path).toEqual([true, false, false, false])
    expect([shared.test(mine.cache), shared.test(another.cache)], `${path}: ${mine.cache}`).toEqual([false, false])
    const [, strangers, nobodys] = await asked(path, { rsc: '1' })
    expect([strangers.text.includes(recipient), nobodys.text.includes(recipient)], `${path} as a script fetches it`).toEqual([false, false])
  }
  const [, another, anonymous] = await asked(detail)
  expect([another.text.includes(missing), anonymous.text.includes(missing)]).toEqual([true, true])

  await page.goto(detail)
  await hydrated(page, 'main button[aria-haspopup=dialog]')
  let sent: { url: string; headers: Record<string, string>; body: Buffer } | undefined
  await page.route('**/vi/orders/detail**', async (route) => {
    const request = route.request()
    if (request.method() !== 'POST') return route.fallback()
    sent = { url: request.url(), headers: await request.allHeaders(), body: request.postDataBuffer() ?? Buffer.alloc(0) }
    await route.abort()
  })
  await (await cancelShown(page, 'Mây Tre Lá')).getByRole('button', { name: 'Hủy đơn', exact: true }).click()
  await expect(shown(page, /Chưa nhận được trả lời, nên chưa biết đơn đã hủy được hay chưa/)).toBeVisible()
  await page.unroute('**/vi/orders/detail**')
  if (!sent) throw new Error('the dialog sent nothing')
  const { url, body } = sent
  const headers = Object.fromEntries(Object.entries(sent.headers).filter(([name]) => !['content-length', 'cookie'].includes(name)))
  for (const origin of ['https://evil.example', 'null']) expect((await page.request.post(url, { headers: { ...headers, origin }, data: body })).status(), origin).toBeGreaterThanOrEqual(400)
  const byAStranger = await stranger.request.post(url, { headers, data: body })
  expect([byAStranger.status(), (await byAStranger.text()).includes('"refused":"missing"')], 'a stranger sends the press of the order\'s buyer').toEqual([200, true])
  expect((await asked(detail))[0].text.includes('Hủy đơn này')).toBe(true)
  await page.goto(`/vi/p/${hat.slug}`)
  await expect(stockLine(page)).toHaveText(`Còn ${hat.stock - 1} sản phẩm`)
  const own = await page.request.post(url, { headers, data: body })
  expect([own.status(), (await own.text()).includes('"refused"')]).toEqual([200, false])
  await page.reload()
  await expect(stockLine(page)).toHaveText(`Còn ${hat.stock} sản phẩm`)

  const id = detail.slice(detail.indexOf('?'))
  for (const search of ['', '?id=', '?id=khong-co', '?id=00000000-0000-4000-8000-000000000000', '?id=a&id=b', '?id[]=1', `?id=${encodeURIComponent("' or 1=1 --")}`, `?id=${'x'.repeat(4000)}`, '?id=%00', `${id}0`, `${id}&id=x`]) {
    const [mine] = await asked(`/vi/orders/detail${search}`)
    expect([mine.status, mine.text.includes(missing), mine.text.includes('__next_error__'), mine.text.includes(recipient)], search.slice(0, 60)).toEqual([200, true, false, false])
  }
  const hostile = ['status=x', 'status[]=pending', 'status=pending&status=cancelled', `status=${encodeURIComponent("pending' or 1=1 --")}`, 'page=0', 'page=-1', 'page=1e9', 'page=abc', `page=${'9'.repeat(400)}`, 'page=%00', 'page[]=2&page[]=3', 'status=cancelled&page=77']
  for (const search of hostile) {
    const [mine] = await asked(`/vi/orders?${search}`)
    expect([mine.status, mine.text.includes('Tất cả (1)'), mine.text.includes('__next_error__')], search.slice(0, 60)).toEqual([200, true, false])
  }
  for (const search of ['code=', 'code[]=MAY10', 'code=a&code=b', `code=${'A'.repeat(5000)}`, 'code=%00', `code=${encodeURIComponent('<script>alert(1)</script>')}`, 'code=TET7%0d%0aSet-Cookie:%20x=1', `code=${encodeURIComponent("TET7' or 1=1 --")}`]) {
    const answer = await page.request.get(`/vi/checkout?${search}`)
    const text = await answer.text()
    expect([answer.status(), text.includes(recipient), text.includes('__next_error__'), text.includes('<script>alert(1)'), answer.headers()['set-cookie']?.includes('x=1') ?? false], search.slice(0, 60)).toEqual([200, true, false, false, false])
  }
  expect((await asked('/fr/orders'))[0].status).toBe(404)
  await stranger.close()
  await nobody.close()
})
