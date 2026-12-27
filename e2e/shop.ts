import { createHash, createHmac, randomBytes, randomInt } from 'node:crypto'
import { expect, test as base, type Browser, type Page } from '@playwright/test'
import { Client } from 'pg'
import { madeUpSecrets } from '../playwright.config'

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

export const settled = (page: Page) => expect(page.locator('[aria-busy=true], [data-standing-in]')).toHaveCount(0)

export async function choose(page: Page, quantity: number) {
  await settled(page)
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
  await settled(page)
}

export async function openOrder(page: Page, shop: string) {
  await page.getByRole('link', { name: new RegExp(`^Xem đơn ${shop}`) }).first().click()
  await expect(page.getByRole('heading', { level: 1, name: `Đơn từ ${shop}` })).toBeVisible()
  await hydrated(page, 'main button[aria-haspopup=dialog]')
}

export async function cancelShown(page: Page, shop: string) {
  await page.getByRole('button', { name: 'Hủy đơn này' }).click()
  const dialog = page.getByRole('dialog', { name: `Hủy đơn từ ${shop}?` })
  await expect(dialog).toBeVisible()
  return dialog
}

export const cup = { slug: 'coc-su-soc-vang-300-ml', name: 'Cốc sứ sọc vàng 300 ml' }
export const neverOrdered = { slug: 'hop-go-kham-xa-cu', name: 'Hộp gỗ khảm xà cừ' }
export const basket = { name: 'Giỏ cói đi chợ', description: 'Giỏ cói đan tay, quai da, đựng vừa một buổi chợ.', category: 'Thủ công', price: '180000', stock: '5', photos: ['Giỏ mây đan đựng đầy táo xanh trên bàn gỗ', 'Chiếc gùi mây đan hoa văn có quai đeo, đứng trên nền trắng'] }

export async function enter(page: Page, role: 'Người mua' | 'Người bán' | 'Quản trị') {
  const bar = page.getByRole('complementary', { name: 'Bản demo' })
  await hydrated(page, 'aside form')
  await bar.getByRole('button', { name: role, exact: true }).click()
  await expect(bar.getByRole('button', { name: role, exact: true })).toHaveAttribute('aria-pressed', 'true')
}

export async function toSeller(page: Page, path = '', title = 'Khu người bán') {
  await page.goto(`/vi/seller${path}`)
  await expect(page.getByRole('heading', { level: 1, name: title })).toBeVisible()
  await settled(page)
}

export async function asSeller(page: Page, path = '', title?: string) {
  await page.goto('/vi/credits')
  await enter(page, 'Người bán')
  await toSeller(page, path, title)
}

export const productRow = (page: Page, name: string) => page.getByRole('table', { name: 'Sản phẩm của gian hàng' }).getByRole('row').filter({ hasText: name })

export async function choosePhotos(page: Page, named: string[]) {
  await page.getByRole('button', { name: 'Chọn ảnh từ thư viện' }).click()
  const library = page.getByRole('dialog', { name: 'Thư viện ảnh' })
  await expect(library).toBeVisible()
  for (const name of named) await library.getByRole('button', { name }).click()
  await expect(library.getByRole('status')).toContainText(`Đã chọn ${named.length} trên`)
  return library
}

export async function fillProduct(page: Page, typed: Partial<typeof basket>) {
  await hydratedInTheShownPage(page, 'form')
  if (typed.name !== undefined) await page.getByRole('textbox', { name: 'Tên sản phẩm' }).fill(typed.name)
  if (typed.description !== undefined) await page.getByRole('textbox', { name: 'Mô tả' }).fill(typed.description)
  if (typed.category !== undefined) await page.getByRole('combobox', { name: 'Danh mục' }).selectOption({ label: typed.category })
  if (typed.price !== undefined) await page.getByRole('textbox', { name: 'Giá bán (₫)' }).fill(typed.price)
  if (typed.stock !== undefined) await page.getByRole('textbox', { name: 'Số lượng trong kho' }).fill(typed.stock)
  if (typed.photos) await (await choosePhotos(page, typed.photos)).getByRole('button', { name: 'Xong' }).click()
}

export const hydratedInTheShownPage = (page: Page, selector: string) =>
  page.waitForFunction((found) => {
    const shownNow = [...document.querySelectorAll('main')].find((each) => each.checkVisibility())
    return Object.keys(shownNow?.querySelector(found) ?? {}).some((key) => key.startsWith('__reactProps$'))
  }, selector)

export async function toEdit(page: Page, name: string) {
  await toSeller(page, '/products', 'Sản phẩm của gian hàng')
  await productRow(page, name).getByRole('link', { name: `Sửa ${name}` }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Sửa sản phẩm' })).toBeVisible()
  await settled(page)
  await hydratedInTheShownPage(page, 'form')
}

export async function openEdit(page: Page, slug: string) {
  await toSeller(page, `/products/edit?slug=${slug}`, 'Sửa sản phẩm')
  await hydrated(page, 'main form')
}

export async function toAdmin(page: Page, path = '', title = 'Khu quản trị') {
  await page.goto(`/vi/admin${path}`)
  await expect(page.getByRole('heading', { level: 1, name: title })).toBeVisible()
  await settled(page)
}

export async function asAdmin(page: Page, path = '', title?: string) {
  await page.goto('/vi/credits')
  await enter(page, 'Quản trị')
  await toAdmin(page, path, title)
}

/** The line of an admin page that says what the last change did: it stands outside every row, so it is still there when the row has left the list, and it takes the focus. */
export const saidByThePage = (page: Page) => page.locator('main p[role=status][tabindex="-1"]').filter({ visible: true })

export const userRow = (page: Page, name: string) => page.getByRole('table', { name: 'Người dùng' }).getByRole('row').filter({ hasText: name })

export async function suspendShown(page: Page, name: string) {
  await hydratedInTheShownPage(page, 'button[aria-haspopup=dialog]')
  await userRow(page, name).getByRole('button', { name: `Khóa tài khoản của ${name}` }).click()
  const dialog = page.getByRole('dialog', { name: 'Khóa tài khoản này?' })
  await expect(dialog).toBeVisible()
  return dialog
}

export async function suspend(page: Page, name: string, reason: string) {
  const dialog = await suspendShown(page, name)
  await dialog.getByRole('textbox', { name: 'Lý do khóa' }).fill(reason)
  await dialog.getByRole('button', { name: 'Khóa tài khoản', exact: true }).click()
  await expect(saidByThePage(page)).toHaveText('Đã khóa tài khoản. Người này đã bị đăng xuất.')
}

/**
 * A second browser in the sandbox of the first, signed in as one of its demo accounts. The site gives a sandbox one session at a time, so the test writes this one itself,
 * with a token sealed as src/server/auth/session.ts seals one, to see what a browser that is still signed in meets when its account is suspended.
 */
export async function secondBrowser(page: Page, browser: Browser, baseURL: string, role: 'buyer' | 'seller') {
  const mine = (await page.context().cookies()).find((each) => each.name === '__Host-cm_session')?.value ?? ''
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
  const second = await context.newPage()
  const handOver = '**/a-session-for-the-test'
  await second.route(handOver, (route) => route.fulfill({ status: 200, contentType: 'text/plain', headers: { 'set-cookie': `__Host-cm_session=${token}; Path=/; HttpOnly; Secure; SameSite=Lax` }, body: 'ok' }))
  await second.goto('/a-session-for-the-test')
  await second.unroute(handOver)
  expect((await context.cookies()).map((each) => each.value), 'the second browser holds the token').toContain(token)
  return second
}
