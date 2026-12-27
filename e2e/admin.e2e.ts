import { createHash, createHmac, randomBytes } from 'node:crypto'
import type { Browser, Page } from '@playwright/test'
import { Client } from 'pg'
import { madeUpSecrets } from '../playwright.config'
import { anAddress, asAdmin, enter, expect, hydratedInTheShownPage, settled, suspend, suspendShown, test, toAdmin, toOrders, userRow } from './shop'

const cookie = '__Host-cm_session'
const shared = /public|s-maxage/
const bar = (page: Page) => page.getByRole('complementary', { name: 'Bản demo' })
const noError = async (page: Page) => expect(await page.locator('#__next_error__').count()).toBe(0)

/**
 * A second browser in the sandbox of the first, signed in as one of its demo accounts. The site gives a sandbox one session at a time, so the test writes this one itself,
 * with a token sealed as src/server/auth/session.ts seals one, to see what a browser that is still signed in meets when its account is suspended.
 */
async function secondBrowser(page: Page, browser: Browser, baseURL: string, role: 'buyer' | 'seller') {
  const mine = (await page.context().cookies()).find((each) => each.name === cookie)?.value ?? ''
  const sealed = `${randomBytes(32).toString('base64url')}.${Math.ceil(Date.now() / 1000) + 3_600}`
  const token = `${sealed}.${createHmac('sha256', madeUpSecrets.IP_HASH_SECRET).update(`session:${sealed}`).digest('base64url')}`
  const hashed = (value: string) => createHash('sha256').update(value).digest('hex')
  const database = new Client({ connectionString: process.env.DATABASE_URL })
  await database.connect()
  try {
    const made = await database.query(
      'insert into sessions (token_hash, sandbox_id, user_id, expires_at) select $1, s.sandbox_id, u.id, s.expires_at from sessions s join users u on u.sandbox_id = s.sandbox_id and u.is_demo and u.role::text = $3 where s.token_hash = $2',
      [hashed(token), hashed(mine), role],
    )
    expect(made.rowCount, 'a session beside the first, in the same sandbox').toBe(1)
  } finally {
    await database.end()
  }
  const context = await browser.newContext({ baseURL, extraHTTPHeaders: { 'x-real-ip': anAddress() } })
  await context.addCookies([{ name: cookie, value: token, url: baseURL, httpOnly: true, secure: true, sameSite: 'Lax' }])
  return context.newPage()
}

test('an admin suspends the demo buyer: the buyer\'s own browser is signed out at its next request and cannot take the role again, the log says who did what and why; reactivated, the buyer enters again', async ({ page, browser, baseURL }) => {
  await asAdmin(page, '/users', 'Người dùng')
  const buyer = await secondBrowser(page, browser, baseURL!, 'buyer')
  await toOrders(buyer)
  await expect(bar(buyer)).toContainText('Bạn là Người mua thử')
  await expect(buyer.getByRole('link', { name: /^Xem đơn / }).first()).toBeVisible()

  await suspend(page, 'Người mua thử', 'Thử khóa từ trang quản trị')
  await expect(userRow(page, 'Người mua thử').getByText('Đã khóa', { exact: true })).toBeVisible()
  await expect(userRow(page, 'Người mua thử').getByRole('button', { name: 'Mở khóa của Người mua thử' })).toBeVisible()

  await buyer.reload()
  await expect(bar(buyer)).toContainText('Bạn chưa đăng nhập')
  await settled(buyer)
  await expect(buyer.getByRole('link', { name: /^Xem đơn / })).toHaveCount(0)
  await hydratedInTheShownPage(buyer, 'aside form')
  await bar(buyer).getByRole('button', { name: 'Người mua', exact: true }).click()
  await expect(bar(buyer).getByRole('alert')).toHaveText('Tài khoản thử của vai này đang bị khóa trong bản demo của bạn. Chọn vai Quản trị để mở khóa, hoặc bấm “Làm lại từ đầu”.')
  await expect(bar(buyer)).toContainText('Bạn chưa đăng nhập')

  await toAdmin(page, '/audit', 'Nhật ký quản trị')
  const newest = page.getByRole('table', { name: 'Nhật ký quản trị' }).getByRole('row').nth(1)
  await expect(newest).toContainText('Khóa tài khoản')
  await expect(newest).toContainText('Người mua thử · mua@chomay.example')
  await expect(newest).toContainText('Quản trị thử')
  await expect(newest).toContainText('Thử khóa từ trang quản trị')

  await toAdmin(page, '/users', 'Người dùng')
  await hydratedInTheShownPage(page, 'form')
  await userRow(page, 'Người mua thử').getByRole('button', { name: 'Mở khóa của Người mua thử' }).click()
  await expect(userRow(page, 'Người mua thử').getByRole('status')).toHaveText('Đã mở khóa. Người này đăng nhập lại được.')
  await expect(userRow(page, 'Người mua thử').getByText('Đang hoạt động', { exact: true })).toBeVisible()
  await buyer.reload()
  await expect(bar(buyer)).toContainText('Bạn chưa đăng nhập')
  await enter(buyer, 'Người mua')
  await toOrders(buyer)
  await expect(buyer.getByRole('link', { name: /^Xem đơn / }).first()).toBeVisible()
  await buyer.context().close()
})

test('the admin area is an address that leads nowhere for nobody, a buyer and a seller, in the page, in what a script fetches and in what is fetched ahead; an admin reaches the accounts of their own sandbox only, and no page of the area is marked for a shared cache', async ({ page, browser, baseURL }) => {
  const name = `Khách Riêng ${Date.now()}`
  await page.goto('/vi/register')
  await hydratedInTheShownPage(page, 'form')
  await page.getByRole('textbox', { name: 'Tên hiển thị' }).fill(name)
  await page.getByRole('textbox', { name: 'Email' }).fill('khach-rieng@chomay.example')
  await page.getByLabel('Mật khẩu').fill('mật khẩu dài 12')
  await page.getByRole('button', { name: 'Tạo tài khoản' }).click()
  await expect(bar(page)).toContainText(`Bạn là ${name}`)
  const [seller, elsewhere, nobody] = [await secondBrowser(page, browser, baseURL!, 'seller'), await (await browser.newContext({ baseURL, extraHTTPHeaders: { 'x-real-ip': anAddress() } })).newPage(), await browser.newContext({ baseURL })]
  await asAdmin(elsewhere, '/users', 'Người dùng')
  const asked = async (path: string, headers: Record<string, string> = {}) => {
    const answers = await Promise.all([page.request, seller.request, nobody.request, elsewhere.request].map((each) => each.get(path, { headers })))
    return Promise.all(answers.map(async (answer) => ({ status: answer.status(), cache: answer.headers()['cache-control'] ?? '', text: await answer.text() })))
  }
  const ofTheArea = /Khu quản trị|Admin area|quantri@chomay\.example|Nhật ký quản trị|Audit log/
  for (const path of ['/vi/admin', '/vi/admin/users', '/vi/admin/audit', '/en/admin', '/en/admin/users?q=mua&status=suspended&page=2', '/vi/admin/audit?page=2']) {
    const [buyer, selling, anonymous, admin] = await asked(path)
    const nowhere = path.startsWith('/en') ? 'This page is not here' : 'Không tìm thấy trang này'
    expect([buyer, selling, anonymous].map(({ status, text }) => [status, text.includes(nowhere), ofTheArea.test(text)]), path).toEqual([[200, true, false], [200, true, false], [200, true, false]])
    expect([admin.status, admin.text.includes(nowhere), ofTheArea.test(admin.text), admin.text.includes(name)], `${path} as the admin of another sandbox`).toEqual([200, false, true, false])
    expect([buyer, selling, admin].map(({ cache }) => shared.test(cache)), `${path}: ${admin.cache}`).toEqual([false, false, false])
    for (const ahead of [undefined, '2', '3', '4']) {
      const flights = await asked(path, { rsc: '1', ...(ahead && { 'next-router-prefetch': ahead }) })
      expect(flights.slice(0, 3).map(({ text }) => ofTheArea.test(text)), `${path} as a script fetches it (${ahead})`).toEqual([false, false, false])
      expect([shared.test(flights[3].cache) && ofTheArea.test(flights[3].text), flights[3].text.includes(name)], `${path} fetched ahead by an admin (${ahead})`).toEqual([false, false])
    }
  }
  await page.goto('/vi/admin/users')
  await expect(page.getByRole('heading', { level: 1, name: 'Không tìm thấy trang này' })).toBeVisible()
  await expect(page).toHaveTitle('Không tìm thấy trang này · Chợ Mây')
  await enter(page, 'Quản trị')
  await toAdmin(page, '/users', 'Người dùng')
  await expect(page).toHaveTitle('Người dùng · Khu quản trị · Chợ Mây')
  const theirs = await userRow(page, name).locator('[name=user]').first().inputValue()
  await suspendShown(elsewhere, 'Người mua thử')
  await elsewhere.locator('dialog[open] [name=user]').evaluate((field: HTMLInputElement, id) => (field.value = id), theirs)
  await elsewhere.getByRole('textbox', { name: 'Lý do khóa' }).fill('Tài khoản của bản demo khác')
  await elsewhere.getByRole('dialog').getByRole('button', { name: 'Khóa tài khoản', exact: true }).click()
  await expect(elsewhere.getByText('Không tìm thấy tài khoản này trong bản demo của bạn.')).toBeVisible()
  await page.reload()
  await expect(userRow(page, name).getByText('Đang hoạt động', { exact: true })).toBeVisible()
  for (const each of [seller.context(), elsewhere.context(), nobody]) await each.close()
})

test('what an address or a form of the admin area carries is held to its shape: made-up parameters are pages, never errors; a form changed by hand is refused in words; a press from another origin is refused and suspends nobody', async ({ page, baseURL }) => {
  await asAdmin(page)
  for (const query of ['/users?q=%27%20or%201%3D1%20--&status=deleted&page=-1', `/users?q=${'x'.repeat(9_000)}`, '/users?page=1e9&status=', '/users?q=a&q=b&status=active&status=suspended&page=2&page=3', '/users?q=%00%E2%80%AE%3Cscript%3E', '/audit?page=abc', '/audit?page=999999999999', '/audit?page=2&page=x', '?page=7']) {
    const answer = await page.goto(`/vi/admin${query}`)
    expect(answer?.status(), query).toBe(200)
    await settled(page)
    await expect(page.getByRole('heading', { level: 1 }).filter({ visible: true }), query).toHaveText(/^(Khu quản trị|Người dùng|Nhật ký quản trị)$/)
    await noError(page)
  }
  await toAdmin(page, '/users?q=nguoi+mua', 'Người dùng')
  await expect(page.getByRole('table', { name: 'Người dùng' }).getByRole('row')).toHaveCount(2)
  const hostile: [field: string, value: string, said: string][] = [
    ['user', "1' or '1'='1", 'Không tìm thấy tài khoản này trong bản demo của bạn.'],
    ['user', '00000000-0000-4000-8000-000100000003', 'Bạn không tự khóa được tài khoản của mình.'],
    ['do', 'delete', 'Không tìm thấy tài khoản này trong bản demo của bạn.'],
  ]
  for (const [field, value, said] of hostile) {
    await page.reload()
    const dialog = await suspendShown(page, 'Người mua thử')
    await dialog.locator(`[name=${field}]`).evaluate((input: HTMLInputElement, typed) => (input.value = typed), value)
    await dialog.getByRole('textbox', { name: 'Lý do khóa' }).fill('Sửa form bằng tay')
    await dialog.getByRole('button', { name: 'Khóa tài khoản', exact: true }).click()
    await expect(userRow(page, 'Người mua thử').getByRole('alert').filter({ visible: true }), `${field}: ${value}`).toHaveText(said)
    await noError(page)
  }
  await page.reload()
  let sent: { url: string; headers: Record<string, string>; body: Buffer } | undefined
  await page.route('**/vi/admin/users**', async (route) => {
    const request = route.request()
    if (request.method() !== 'POST') return route.fallback()
    sent = { url: request.url(), headers: await request.allHeaders(), body: request.postDataBuffer() ?? Buffer.alloc(0) }
    await route.abort()
  })
  const dialog = await suspendShown(page, 'Người mua thử')
  await dialog.getByRole('textbox', { name: 'Lý do khóa' }).fill('Bấm từ trang khác')
  await dialog.getByRole('button', { name: 'Khóa tài khoản', exact: true }).click()
  await expect(page.getByText('Chưa rõ việc này đã xong chưa. Mời bạn tải lại trang để xem.')).toBeVisible()
  await page.unroute('**/vi/admin/users**')
  if (!sent) throw new Error('the form sent nothing')
  const headers = Object.fromEntries(Object.entries(sent.headers).filter(([header]) => header !== 'content-length'))
  for (const origin of ['https://evil.example', 'null', 'http://127.0.0.1:1']) {
    const forged = await page.request.post(sent.url, { headers: { ...headers, origin }, data: sent.body, maxRedirects: 0 })
    expect(forged.status() >= 400, origin).toBe(true)
  }
  await page.reload()
  await expect(userRow(page, 'Người mua thử').getByText('Đang hoạt động', { exact: true })).toBeVisible()
  expect((await page.request.post(sent.url, { headers: { ...headers, origin: baseURL! }, data: sent.body, maxRedirects: 0 })).status()).toBe(200)
  await page.reload()
  await expect(userRow(page, 'Người mua thử').getByText('Đã khóa', { exact: true })).toBeVisible()
})
