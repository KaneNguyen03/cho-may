import { execFileSync } from 'node:child_process'
import { existsSync, mkdtempSync, readdirSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { madeUpSecrets, uploadFolder } from '../playwright.config'
import { anAddress, asSeller, basket, enter, expect, fillProduct, productRow, shown, test, toSeller } from './shop'

const photograph = 'public/catalog/gio-may-800.webp'
const address = /^\/api\/media\/[0-9a-f-]{36}$/
const kept = (sandbox: string) => (existsSync(join(uploadFolder, sandbox)) ? readdirSync(join(uploadFolder, sandbox)) : [])

test('a seller adds their own photograph to a product; it is stored written again, served to their sandbox only, and its file leaves with the sandbox at the next clean-up', async ({ page, browser, request }) => {
  await asSeller(page, '/products/new', 'Thêm sản phẩm')
  await fillProduct(page, { ...basket, photos: undefined })
  await expect(shown(page, /Còn 6 lượt tải\.$/)).toBeVisible()
  const file = page.locator('main form input[type=file]')
  await file.setInputFiles({ name: 'ghi-chu.jpg', mimeType: 'image/jpeg', buffer: Buffer.from('<script>alert(1)</script> this is no picture') })
  await expect(page.getByRole('alert').filter({ hasText: 'Không đọc được tệp này. Hãy chọn ảnh JPEG, PNG hoặc WebP.' })).toBeVisible()
  await expect(shown(page, /Còn 6 lượt tải\.$/)).toBeVisible()

  await file.setInputFiles(photograph)
  await expect(shown(page, 'Đã tải ảnh lên và thêm vào sản phẩm.')).toBeVisible()
  await expect(shown(page, /Còn 5 lượt tải\.$/)).toBeVisible()
  const chosen = page.locator('main form fieldset > ul').getByRole('img', { name: 'Ảnh bạn tải lên, số 1' })
  const src = (await chosen.getAttribute('src')) ?? ''
  expect(src).toMatch(address)
  await chosen.scrollIntoViewIfNeeded()
  await expect.poll(() => chosen.evaluate((image: HTMLImageElement) => image.complete && image.naturalWidth)).toBe(800)

  const mine = await page.request.get(src)
  const { 'content-type': type, 'cache-control': cache, 'x-content-type-options': sniff, 'content-disposition': named, etag } = mine.headers()
  expect([mine.status(), type, cache, sniff, named, etag]).toEqual([200, 'image/webp', 'private, no-cache', 'nosniff', 'inline; filename="photo.webp"', `"${src.split('/').pop()}"`])
  const body = await mine.body()
  expect([body.toString('latin1', 0, 4), body.toString('latin1', 8, 12), body.includes('EXIF'), body.equals(readFileSync(photograph))]).toEqual(['RIFF', 'WEBP', false, false])
  expect((await page.request.get(src, { headers: { 'if-none-match': etag } })).status()).toBe(304)
  const [sandbox] = readdirSync(uploadFolder).filter((folder) => kept(folder).includes(`${src.split('/').pop()}.webp`))
  expect(readFileSync(join(uploadFolder, sandbox, kept(sandbox)[0])).equals(body)).toBe(true)

  await page.getByRole('button', { name: 'Gửi duyệt' }).click()
  await expect(productRow(page, basket.name)).toContainText('Chờ duyệt')
  const thumbnail = productRow(page, basket.name).getByRole('img')
  await expect(thumbnail).toHaveAttribute('src', src)
  await expect.poll(() => thumbnail.evaluate((image: HTMLImageElement) => image.complete && image.naturalWidth)).toBe(800)

  const elsewhere = await browser.newContext({ extraHTTPHeaders: { 'x-real-ip': anAddress() } })
  const theirs = await elsewhere.newPage()
  await asSeller(theirs)
  expect([(await theirs.request.get(src)).status(), (await request.get(src)).status()], 'a seller of another sandbox, and nobody').toEqual([404, 404])
  await elsewhere.close()

  await page.getByRole('complementary', { name: 'Bản demo' }).getByRole('button', { name: 'Làm lại từ đầu' }).click()
  await expect(page.getByRole('complementary', { name: 'Bản demo' }).getByRole('button', { name: 'Làm lại từ đầu' })).toHaveCount(0)
  expect([(await page.request.get(src)).status(), kept(sandbox).length], 'after a start-over the photograph is not found at once, and its file waits for the clean-up').toEqual([404, 1])
  const cleaned = await request.get('/api/cron/cleanup', { headers: { authorization: `Bearer ${madeUpSecrets.CRON_SECRET}` } })
  expect([cleaned.status(), kept(sandbox)], 'after the clean-up').toEqual([200, []])
})

test('the upload takes a photograph only from this site\'s own page and only from a seller: another origin, no origin, a buyer and nobody are refused, and a file is judged by its bytes whatever it is called', async ({ page, baseURL, request }) => {
  await asSeller(page)
  const send = (headers: Record<string, string>, data: Buffer, from = page.request) => from.post('/api/upload', { headers, data, maxRedirects: 0 })
  const answer = async (sent: ReturnType<typeof send>) => [(await sent).status(), await (await sent).json()]
  const picture = readFileSync(photograph)
  const own = { origin: baseURL ?? '' }
  for (const origin of ['https://evil.example', 'null', 'http://127.0.0.1:1']) expect(await answer(send({ origin }, picture)), origin).toEqual([403, { refused: 'origin' }])
  expect(await answer(send({}, picture)), 'no origin').toEqual([403, { refused: 'origin' }])
  expect(await answer(send({ ...own, 'sec-fetch-site': 'cross-site' }, picture)), 'a browser that says it crosses sites').toEqual([403, { refused: 'origin' }])
  expect(await answer(send({ ...own, 'content-type': 'image/jpeg', 'x-file-name': 'anh.jpg' }, Buffer.from('<!doctype html><script>alert(1)</script>'))), 'a web page declared a JPEG').toEqual([415, { refused: 'type' }])
  expect(await answer(send({ ...own, 'content-type': 'image/png' }, Buffer.concat([picture, Buffer.from('PK\x03\x04')]))), 'a picture with an archive behind it').toEqual([422, { refused: 'extra' }])
  expect(await answer(send(own, Buffer.alloc(3 * 1024 * 1024 + 1))), 'one byte over the bound').toEqual([413, { refused: 'large' }])
  expect(await answer(send(own, picture, request)), 'nobody').toEqual([401, { refused: 'nobody' }])
  const taken = await send({ ...own, 'content-type': 'text/html', 'x-file-name': '../../etc/passwd' }, picture)
  const { upload, src } = await taken.json()
  expect([taken.status(), src]).toEqual([201, `/api/media/${upload}`])
  expect(readdirSync(uploadFolder, { recursive: true }).map(String).filter((name) => /passwd|\.\./.test(name))).toEqual([])
  await enter(page, 'Người mua')
  expect(await answer(send(own, picture)), 'a buyer of the same sandbox').toEqual([403, { refused: 'role' }])
  expect((await page.request.get(src)).status(), 'a buyer of the same sandbox is served the photograph').toBe(200)
  for (const made of ['khong-co', '00000000-0000-4000-8000-000000000000', `${upload}.webp`, '..%2F..%2Fpackage.json']) expect((await page.request.get(`/api/media/${made}`)).status(), made).toBe(404)
  for (const method of ['put', 'delete', 'patch'] as const) expect((await page.request[method](src, { headers: own })).status(), method).toBe(405)
})

test('a sandbox takes six photographs: the seventh is refused in words, and the form says so before it is tried', async ({ page, baseURL }, { project }) => {
  test.skip(project.name !== 'phone', 'six of the fifty uploads a day are enough for one run')
  await asSeller(page)
  const picture = readFileSync(photograph)
  for (let sent = 0; sent < 6; sent++) expect((await page.request.post('/api/upload', { headers: { origin: baseURL ?? '' }, data: picture })).status()).toBe(201)
  const seventh = await page.request.post('/api/upload', { headers: { origin: baseURL ?? '' }, data: picture })
  expect([seventh.status(), await seventh.json()]).toEqual([429, { refused: 'full' }])
  await toSeller(page, '/products/new', 'Thêm sản phẩm')
  await expect(shown(page, 'Bản demo này đã dùng hết 6 lượt tải ảnh. Bạn vẫn chọn được ảnh từ thư viện.')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Tải ảnh của bạn lên' })).toBeDisabled()
  await page.getByRole('button', { name: 'Chọn ảnh từ thư viện' }).click()
  await expect(page.getByRole('dialog', { name: 'Thư viện ảnh' }).getByRole('button', { name: /^Ảnh bạn tải lên, số \d$/ })).toHaveCount(6)
})

test('every file of the golden set that must be refused is refused by the built app with the answer the set gives, whatever name and type it claims, and none of them is stored', async ({ page, baseURL }, { project }) => {
  test.skip(project.name !== 'phone', 'the set does not depend on the size of the screen')
  await asSeller(page)
  const statuses: Record<string, number> = { empty: 400, large: 413, type: 415 }
  const own = await page.request.post('/api/upload', { headers: { origin: baseURL ?? '' }, data: readFileSync(photograph) })
  const { upload } = await own.json()
  const [sandbox] = readdirSync(uploadFolder).filter((folder) => kept(folder).includes(`${upload}.webp`))
  const made = mkdtempSync(join(tmpdir(), 'golden-uploads-'))
  execFileSync('node', ['evals/golden/uploads/make.mjs', made])
  const { cases }: { cases: { name: string; claims: { name: string; type: string }; expect: string | object }[] } = JSON.parse(readFileSync('evals/golden/uploads/cases.json', 'utf8'))
  for (const each of cases) {
    if (typeof each.expect !== 'string') continue
    const data = readFileSync(join(made, `${each.name}.${each.claims.name.split('.').pop()}`))
    const answer = await page.request.post('/api/upload', { headers: { origin: baseURL ?? '', 'content-type': each.claims.type, 'x-file-name': each.claims.name }, data })
    expect([answer.status(), await answer.json()], each.name).toEqual([statuses[each.expect] ?? 422, { refused: each.expect }])
  }
  expect(kept(sandbox), 'the folder of this sandbox holds the one photograph it held before').toEqual([`${upload}.webp`])
  await toSeller(page, '/products/new', 'Thêm sản phẩm')
  await expect(shown(page, /Còn 5 lượt tải\.$/)).toBeVisible()
})
