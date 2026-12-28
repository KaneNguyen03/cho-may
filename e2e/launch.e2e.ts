import { mkdirSync } from 'node:fs'
import type { Locator, Page } from '@playwright/test'
import { siteAddress } from '../src/site'
import { add, applyCode, asAdmin, asSeller, expect, filter, hat, hydratedInTheShownPage, settled, test, toAdmin, toCheckout } from './shop'

const folder = process.env.CAPTURES ?? 'node_modules/.cache/e2e-captures'
const ofAVisitor = /\/(cart|checkout|orders|seller|admin|sign-in|register|search|api)(\/|$|\?)/
const toTheTop = (of: Locator) => of.evaluate((element) => element.scrollIntoView({ block: 'start' }))
const head = (page: Page, selector: string, attribute: string) => page.locator(selector).first().getAttribute(attribute)

async function drawn(page: Page) {
  await page.evaluate(async () => {
    const loaded = [...document.images].map((image) => {
      image.loading = 'eager'
      return image.decode().catch(() => undefined)
    })
    void document.body.offsetHeight
    await new Promise(requestAnimationFrame)
    await Promise.all([document.fonts.ready, ...loaded])
  })
}

test.beforeAll(() => void mkdirSync(folder, { recursive: true }))

test('search engines are let in: robots.txt and the sitemap name the public pages of the template and nothing of one visitor', async ({ request }) => {
  const robots = await request.get('/robots.txt')
  expect((await robots.text()).split('\n').filter(Boolean)).toEqual(['User-Agent: *', 'Allow: /', 'Disallow: /api/', 'Disallow: /healthz', `Sitemap: ${siteAddress}/sitemap.xml`])
  const sitemap = await request.get('/sitemap.xml')
  expect(sitemap.headers()['content-type']).toContain('xml')
  const listed = [...(await sitemap.text()).matchAll(/<loc>([^<]+)<\/loc>/g)].map((found) => found[1])
  expect(listed).toHaveLength((1 + 1 + 8 + 6 + 48) * 2)
  expect(listed.filter((each) => !each.startsWith(`${siteAddress}/vi`) && !each.startsWith(`${siteAddress}/en`))).toEqual([])
  expect(listed.filter((each) => ofAVisitor.test(each) || each.includes('?'))).toEqual([])
  expect(listed).toContain(`${siteAddress}/en/p/${hat.slug}`)
  const card = await request.get('/og-cho-may.png')
  expect([card.status(), card.headers()['content-type']]).toEqual([200, 'image/png'])
})

for (const [path, title] of [
  ['/vi', 'Chợ Mây · Chợ trực tuyến của những gian hàng nhỏ'],
  ['/en', 'Chợ Mây · An online market of small shops'],
  [`/en/p/${hat.slug}`, 'Hand-woven palm-leaf hat · Chợ Mây'],
  ['/vi/c/thu-cong', 'Thủ công · Chợ Mây'],
  ['/vi/shop/may-tre-la', 'Mây Tre Lá · Chợ Mây'],
  ['/en/credits', 'Photo credits · Chợ Mây'],
] as const)
  test(`${path} may be listed, under its own address at the site's one name, with its other language, its words and a card for a shared link`, async ({ page }) => {
    const answer = await page.goto(path)
    expect(answer?.headers()['x-robots-tag']).toBeUndefined()
    await expect(page).toHaveTitle(title)
    expect(await head(page, 'link[rel=canonical]', 'href')).toBe(`${siteAddress}${path}`)
    const other = path.startsWith('/vi') ? path.replace('/vi', '/en') : path.replace('/en', '/vi')
    expect(await head(page, `link[rel=alternate][hreflang=${other.slice(1, 3)}]`, 'href')).toBe(`${siteAddress}${other}`)
    expect((await head(page, 'meta[name=description]', 'content'))?.length).toBeGreaterThan(40)
    expect(await head(page, 'meta[property="og:url"]', 'content')).toBe(`${siteAddress}${path}`)
    expect(await head(page, 'meta[property="og:image"]', 'content')).toBe(`${siteAddress}/og-cho-may.png`)
    expect(await head(page, 'meta[name="twitter:card"]', 'content')).toBe('summary_large_image')
    await expect(page.locator('meta[name=robots]')).toHaveCount(0)
  })

for (const path of ['/vi/cart', '/vi/checkout', '/vi/orders', '/vi/seller', '/vi/admin', '/vi/admin/orders', '/vi/sign-in', '/en/register', '/vi/search?q=non', '/vi/khong-co-trang-nay', '/vi/p/khong-co', '/styleguide'])
  test(`${path} asks not to be listed and names no address to list`, async ({ page }) => {
    await page.goto(path)
    await settled(page)
    expect(await head(page, 'meta[name=robots]', 'content')).toContain('noindex')
    await expect(page.locator('link[rel=canonical]')).toHaveCount(0)
  })

test('no page asked for with a visitor\'s session, in any role, is marked for a shared cache', async ({ page }) => {
  await add(page, hat.slug)
  const pages = ['/vi', '/en', `/vi/p/${hat.slug}`, '/vi/c/thu-cong', '/vi/shop/may-tre-la', '/vi/search?q=non', '/vi/credits', '/vi/cart', '/vi/checkout', '/vi/orders', '/vi/sign-in']
  const areas = ['/vi/seller', '/vi/seller/products', '/vi/seller/orders', '/vi/admin', '/vi/admin/users', '/vi/admin/moderation', '/vi/admin/orders', '/vi/admin/audit']
  for (const path of [...pages, ...areas]) {
    const answer = await page.request.get(path)
    const cache = answer.headers()['cache-control'] ?? ''
    expect([answer.status(), /private|no-store/.test(cache), /public|s-maxage/.test(cache)], `${path}: ${cache}`).toEqual([200, true, false])
  }
})

const everyPage = ['', '/c/thu-cong', '/shop/may-tre-la', `/p/${hat.slug}`, '/search', '/credits', '/cart', '/checkout', '/checkout/done', '/orders', '/orders/detail', '/sign-in', '/register', '/seller', '/seller/profile', '/seller/products', '/seller/products/new', '/seller/products/edit', '/seller/orders', '/seller/orders/detail', '/admin', '/admin/users', '/admin/shops', '/admin/moderation', '/admin/moderation/product', '/admin/categories', '/admin/vouchers', '/admin/orders', '/admin/audit']
const madeUp = [
  `?page=-1&sort=%00&q=${encodeURIComponent("' or 1=1 --")}&status[]=x&id=../../etc/passwd&slug=${'x'.repeat(3000)}&show=%3Cscript%3E&reviews=1e99&code=%F0%9F%98%80&min=NaN&max=Infinity`,
  '?page=99999999999999999999&sort=price&sort=new&q=&status=&id=00000000-0000-4000-8000-000000000000&slug=khong-co&show=ratings&reviews=-0&code=MAY10%00&user=x&shop=x&product=x',
  `?id=${'a'.repeat(36)}&page=2.5&status=delivered%27&slug=%2e%2e%2f&q=${'%C3%A0'.repeat(400)}&next=//evil.example&__proto__[x]=1&constructor=1`,
]

test('every page of the site, handed made-up address parameters, answers a page and never an error: to nobody, and to a visitor in each of the three roles', async ({ page }) => {
  test.setTimeout(240_000)
  const asked = async (who: string) => {
    for (const path of everyPage)
      for (const search of madeUp) {
        const answer = await page.request.get(`/vi${path}${search}`)
        expect([answer.status(), (await answer.text()).includes('__next_error__')], `${who} at ${path}${search.slice(0, 40)}`).toEqual([200, false])
      }
  }
  await asked('nobody')
  await add(page, hat.slug)
  await asked('a buyer')
  await asSeller(page)
  await asked('a seller')
  await asAdmin(page)
  await asked('an admin')
})

test('the screens of the launch, each at this size', async ({ page }, { project }) => {
  test.setTimeout(240_000)
  const { width, height } = page.viewportSize() ?? { width: 0, height: 0 }
  const capture = async (screen: string, of?: Locator, fullPage = false) => {
    await drawn(page)
    const path = `${folder}/${screen}-${project.name}-${width}x${height}.png`
    await (of ? of.screenshot({ path }) : page.screenshot({ path, fullPage }))
  }
  for (const [locale, line] of [['vi', 'Xây dựng bởi Kane Nguyen · Mã nguồn trên GitHub'], ['en', 'Built by Kane Nguyen · Source code on GitHub']] as const) {
    await page.goto(`/${locale}`)
    await settled(page)
    const footer = page.getByRole('contentinfo')
    await expect(footer).toContainText(line)
    await expect(footer.getByRole('link', { name: 'Kane Nguyen' })).toHaveAttribute('href', 'https://kanenguyen.com')
    await expect(footer.getByRole('link', { name: /GitHub$/ })).toHaveAttribute('href', 'https://github.com/KaneNguyen03/cho-may')
    for (const link of await footer.getByRole('link').filter({ hasText: /Kane Nguyen|GitHub/ }).all()) expect((await link.boundingBox())?.height).toBeGreaterThanOrEqual(44)
    if (locale === 'vi') await capture('home')
    await footer.scrollIntoViewIfNeeded()
    await capture(`footer-${locale}`, footer)
  }
  await page.goto(`/vi/p/${hat.slug}`)
  await settled(page)
  await capture('product')
  const ratings = page.getByRole('region', { name: 'Đánh giá' }).filter({ visible: true })
  await expect(ratings).toContainText('5 đánh giá')
  await ratings.scrollIntoViewIfNeeded()
  await capture('product-ratings')

  await add(page, hat.slug, 2)
  await add(page, filter)
  await toCheckout(page)
  await applyCode(page, 'MAY10')
  await expect(page.getByRole('link', { name: 'Bỏ mã' })).toBeVisible()
  await toTheTop(page.getByRole('heading', { name: 'Mã giảm giá' }))
  await capture('checkout-with-a-code')
  await capture('checkout-with-a-code-full', undefined, true)

  await asAdmin(page, '/moderation', 'Kiểm duyệt')
  await toTheTop(page.getByRole('heading', { level: 1, name: 'Kiểm duyệt' }))
  await capture('admin-moderation-queue')
  await toAdmin(page, '/categories', 'Danh mục')
  await hydratedInTheShownPage(page, 'form')
  await page.getByRole('region', { name: 'Danh mục mới' }).getByRole('textbox', { name: 'Tên danh mục' }).fill('Quà Tết')
  await page.getByRole('button', { name: 'Thêm danh mục' }).click()
  await expect(page.getByText('Đã thêm danh mục. Người bán chọn được nó cho sản phẩm.')).toBeVisible()
  await page.goto('/vi')
  await settled(page)
  const row = page.getByRole('navigation', { name: 'Danh mục' }).filter({ visible: true })
  const made = row.getByRole('link', { name: 'Quà Tết' })
  await expect(made).toHaveText('QQuà Tết')
  await expect(made.locator('img')).toHaveCount(0)
  await made.scrollIntoViewIfNeeded()
  await capture('home-category-without-a-photograph', row)
})

const card = `
  <div style="display:flex;align-items:center;gap:56px;width:1200px;height:630px;padding:0 72px;background:var(--color-paper);color:var(--color-ink);box-sizing:border-box">
    <div style="flex:1.15">
      <p style="display:flex;align-items:center;gap:14px;font:600 19px/1 var(--font-be-vietnam-pro);letter-spacing:0.14em;text-transform:uppercase;color:var(--color-pine)">
        <span style="width:44px;height:2px;background:var(--color-ochre)"></span>Bản demo mã nguồn mở
      </p>
      <p style="display:flex;align-items:center;gap:18px;margin-top:26px;font:italic 600 124px/1 var(--font-fraunces);letter-spacing:-0.01em;color:var(--color-pine)">
        <svg viewBox="0 0 24 24" width="104" height="104" fill="currentColor" aria-hidden="true"><path d="M7 18a4 4 0 0 1-.6-7.96A5.5 5.5 0 0 1 17 9.5a4.25 4.25 0 0 1 .5 8.5H7z"/></svg>Chợ Mây
      </p>
      <p style="margin-top:30px;font:500 38px/1.3 var(--font-fraunces)">Chợ họp trên mây,<br /><em style="color:var(--color-pine)">hàng về tận ngõ</em></p>
      <p style="margin-top:28px;padding-top:22px;border-top:1px solid var(--color-line);font:400 23px/1.5 var(--font-be-vietnam-pro);color:var(--color-muted)">Người mua · Người bán · Quản trị<br />Thử ngay bằng một lần chạm, không cần đăng ký</p>
    </div>
    <img src="/hero-cho.jpg" alt="" style="flex:0.85;min-width:0;height:506px;object-fit:cover;border-radius:9999px 9999px 8px 8px;border:1px solid var(--color-line)" />
  </div>`

test('the card a shared link shows is drawn from the look: its tokens, its two typefaces, its cloud and the hero photograph in its arch', async ({ browser, baseURL }, { project }) => {
  test.skip(project.name !== 'desktop', 'one drawing is enough')
  const context = await browser.newContext({ baseURL, viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1 })
  const page = await context.newPage()
  await page.goto('/vi/credits')
  await page.evaluate((markup) => {
    document.body.innerHTML = markup
    document.body.style.margin = '0'
  }, card)
  await drawn(page)
  expect(await page.evaluate(() => [...document.fonts].filter((face) => face.status === 'loaded').map((face) => face.style))).toContain('italic')
  expect(await page.evaluate(() => document.querySelector('img')?.naturalWidth)).toBe(1280)
  await page.screenshot({ path: `${folder}/og-1200x630.png` })
  await context.close()
})
