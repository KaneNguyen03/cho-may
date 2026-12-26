import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { type AddressInfo, createServer } from 'node:net'
import { expect, test } from 'vitest'
import { issueToken, sessionCookie } from '../../server/auth/session'
import { noDatabase } from '../../server/db/testing'
import { list, parseQuery } from '../../features/catalog/listing'
import { seededCatalog } from '../../features/catalog/testing'
import { matching } from '../../features/search/search'

const notBuilt = !process.env.BUILT_APP
const ofTheShop = seededCatalog.products.filter((product) => product.shop === 'may-tre-la')

async function freePort() {
  const probe = createServer().listen(0, '127.0.0.1')
  await once(probe, 'listening')
  const { port } = probe.address() as AddressInfo
  probe.close()
  return port
}

const secrets = { IP_HASH_SECRET: 'a-secret-for-tests-only-0123456789', CRON_SECRET: 'another-secret-for-tests-0123456789' }
Object.assign(process.env, secrets)
const bearer = { authorization: `Bearer ${secrets.CRON_SECRET}` }
const plain = (text: string) => text.replaceAll('&quot;', '"').replaceAll('&#x27;', "'").replaceAll('&lt;', '<').replaceAll('&gt;', '>').replaceAll('&amp;', '&')
const formsOf = (page: string) => [...page.matchAll(/<form[\s\S]*?<\/form>/g)].map(([form]) => form)
const forms = {
  bar: (page: string) => formsOf(page).findLast((form) => form.includes('value="buyer"')) ?? '',
  account: (page: string) => formsOf(page).findLast((form) => form.includes('name="password"')) ?? '',
}
const barOf = (page: string) => plain(forms.bar(page).replace(/<[^>]+>/g, ' '))

function formIn(page: string, which: keyof typeof forms, typed: Record<string, string>) {
  const fields = new FormData()
  for (const [input] of forms[which](page).matchAll(/<input[^>]*type="hidden"[^>]*>/g))
    fields.set(plain(/ name="([^"]*)"/.exec(input)?.[1] ?? ''), plain(/ value="([^"]*)"/.exec(input)?.[1] ?? ''))
  for (const [name, value] of Object.entries(typed)) fields.set(name, value)
  return fields
}

async function answers(address: string) {
  for (let tries = 0; tries < 150; tries++) {
    const response = await fetch(address).catch(() => null)
    if (response?.ok) return
    await new Promise((wait) => setTimeout(wait, 200))
  }
  throw new Error(`${address} did not answer`)
}

test.skipIf(notBuilt)('the built home page answers every request without the database', { timeout: 90_000 }, async () => {
  const base = `http://127.0.0.1:${await freePort()}`
  const app = spawn(process.execPath, ['node_modules/next/dist/bin/next', 'start', '-p', new URL(base).port], {
    env: { ...process.env, ...secrets, DATABASE_URL: 'postgres://127.0.0.1:9/out-of-reach' },
    stdio: ['ignore', 'ignore', 'pipe'],
  })
  let complaints = ''
  app.stderr.on('data', (chunk) => (complaints += chunk))
  try {
    await answers(`${base}/healthz`)
    expect((await fetch(`${base}/api/ready`)).status).toBe(401)
    expect(complaints).not.toContain('not ready')
    expect((await fetch(`${base}/api/ready`, { headers: bearer })).status).toBe(503)
    const inAnHour = new Date(Date.now() + 3_600_000)
    const nobodys = ['x', `${'a'.repeat(43)}.9999999999.${'b'.repeat(43)}`, issueToken(inAnHour).token.replace(/^./, '-'), issueToken(new Date(Date.now() - 1_000)).token]
    const notIssued = nobodys.map((value) => `${sessionCookie}=${value}`)
    for (const cookie of notIssued) {
      const response = await fetch(`${base}/vi`, { headers: { cookie } })
      expect([response.status, barOf(await response.text()).includes('Dùng thử ngay')], cookie).toEqual([200, true])
    }
    expect(complaints).not.toContain('demo: resting')
    const issued = await fetch(`${base}/vi`, { headers: { cookie: `${sessionCookie}=${issueToken(inAnHour).token}` } })
    const shown = await issued.text()
    expect([issued.status, barOf(shown).includes('Dùng thử ngay'), shown.includes('__next_error__')]).toEqual([200, true, false])
    const tapped = await fetch(`${base}/vi`, { method: 'POST', headers: { origin: base }, body: formIn(shown, 'bar', { do: 'buyer' }) })
    expect([tapped.status, barOf(await tapped.text()).includes('Bản demo đang nghỉ, mời bạn quay lại sau.'), tapped.headers.getSetCookie()]).toEqual([200, true, []])
    expect(complaints).toContain('demo: resting, because connect ECONNREFUSED')
    for (const locale of ['vi', 'en', 'vi', 'en']) {
      const response = await fetch(`${base}/${locale}`)
      const listed = new Set((await response.text()).match(new RegExp(`href="/${locale}/p/[^"]+"`, 'g')))
      expect(response.status, locale).toBe(200)
      expect(listed.size, locale).toBe(6 + 12)
      expect((await fetch(`${base}/${locale}/credits`)).status, locale).toBe(200)
    }
    const streamed = async (search: string) => {
      const response = await fetch(`${base}/vi/shop/may-tre-la${search}`)
      const page = await response.text()
      const part = page.slice(page.indexOf('<div hidden id="S:'))
      const shown = [...part.matchAll(/href="\/vi\/p\/([^"]+)"/g)].map(([, slug]) => slug)
      const sound = response.status === 200 && page.includes('<div hidden id="S:') && !/\$RX\(|data-dgst/.test(page)
      return { part, shown, sound }
    }
    const asked = (address: Record<string, string>) => list(ofTheShop, parseQuery(address)).products.map((product) => product.slug)
    const plain = await streamed('')
    expect([plain.sound, plain.shown]).toEqual([true, asked({})])
    const sorted = await streamed('?sort=price-asc&price=100-300')
    expect([sorted.sound, sorted.shown]).toEqual([true, asked({ sort: 'price-asc', price: '100-300' })])
    expect(sorted.shown).not.toEqual(asked({ price: '100-300' }))
    expect(sorted.part).toMatch(/<a [^>]*aria-current="page"[^>]*>Giá tăng dần<\/a>/)
    const second = await streamed('?page=2')
    expect([second.sound, second.shown]).toEqual([true, asked({ page: '2' })])
    expect([second.shown.length, second.part.includes('Trang 2 / 2')]).toEqual([ofTheShop.length - 8, true])
    const nonsense = await streamed('?page=x&sort=%00&price[]=1')
    expect([nonsense.sound, nonsense.shown]).toEqual([true, asked({})])
    for (const address of ['/vi/c/thu-cong?sort=rating', '/en/shop/may-tre-la?page=2'])
      expect((await fetch(`${base}${address}`)).status, address).toBe(200)
    const product = await fetch(`${base}/vi/p/non-la-co-dan-tay`)
    expect([product.status, (await product.text()).includes('Nón lá')]).toEqual([200, true])
    const unknown = ['/vi/c/khong-co', '/vi/shop/khong-co?page=2', '/en/p/khong-co', '/vi/p/%27%20or%201%3D1--', '/vi/gio-hang/la']
    for (const address of unknown) {
      const response = await fetch(`${base}${address}`)
      const title = address.startsWith('/en') ? 'This page is not here' : 'Không tìm thấy trang này'
      const page = await response.text()
      expect([response.status, page.includes(`${title}</h1>`), page.includes('__next_error__')], address).toEqual([200, true, false])
    }
    const searched = async (address: string) => {
      const response = await fetch(`${base}${address}`)
      const page = await response.text()
      const part = page.slice(page.indexOf('<div hidden id="S:'))
      const shown = [...part.matchAll(/href="\/(?:vi|en)\/p\/([^"]+)"/g)].map(([, slug]) => slug)
      return { shown: shown.toSorted(), part, sound: response.status === 200 && part.includes('</h1>') && !/\$RX\(|data-dgst/.test(page) }
    }
    const found = (query: string) => matching(seededCatalog.products, query).map((product) => product.slug).toSorted()
    for (const [address, query] of [['/vi/search?q=ca+phe', 'ca phe'], ['/vi/search?q=ca+fe', 'ca fe'], ['/en/search?q=C%C3%A0+ph%C3%AA', 'Cà phê'], ['/en/search?q=coffee&sort=price-asc', 'coffee']])
      expect(await searched(address), address).toMatchObject({ sound: true, shown: found(query) })
    expect(found('ca fe')).toHaveLength(2)
    expect((await (await fetch(`${base}/vi/search?q=ca+phe`)).text()).includes('<title>“ca phe” · Tìm kiếm · Chợ Mây</title>')).toBe(true)
    expect((await (await fetch(`${base}/vi/search`)).text()).includes('<title>Tìm kiếm · Chợ Mây</title>')).toBe(true)
    const madeUp = Array.from({ length: 12 }, (_, turn) => `/vi/search?q=${turn}zq${'xj'.repeat(turn)}&page=${turn}`)
    const hostile = ["/vi/search?q=%27%3B+drop+table+products%3B+--", `/vi/search?q=${'x'.repeat(4000)}`, '/vi/search?q=1&q=2&sort=%00&page=x', '/vi/search?q=%3Cscript%3E']
    for (const address of [...madeUp, ...hostile]) {
      const nothing = await searched(address)
      expect([nothing.sound, nothing.shown.length, nothing.part.includes('“<script>')], address.slice(0, 60)).toEqual([true, address.includes('q=1&q=2') ? 8 : 4, false])
    }
    expect((await searched('/vi/search')).shown).toHaveLength(8)
    expect((await fetch(`${base}/fr/p/non-la-co-dan-tay`)).status).toBeLessThan(500)
    await new Promise((wait) => setTimeout(wait, 2000))
    expect(complaints).not.toContain('Failed query')
  } finally {
    app.kill()
  }
})

test.skipIf(notBuilt || noDatabase)('on the built app each visitor gets their own demo, by a cookie only the server can make, and no page of one is shown to another', { timeout: 180_000 }, async () => {
  const base = `http://127.0.0.1:${await freePort()}`
  const app = spawn(process.execPath, ['node_modules/next/dist/bin/next', 'start', '-p', new URL(base).port], {
    env: { ...process.env, ...secrets },
    stdio: ['ignore', 'ignore', 'pipe'],
  })
  let complaints = ''
  app.stderr.on('data', (chunk) => (complaints += chunk))
  const visit = async (path: string, cookie = '') => {
    const response = await fetch(`${base}${path}`, { headers: cookie ? { cookie } : {} })
    return { status: response.status, cache: response.headers.get('cache-control') ?? '', page: await response.text() }
  }
  const send = async (path: string, which: keyof typeof forms, typed: Record<string, string>, from: { cookie?: string; address?: string; origin?: string } = {}) => {
    const { page } = await visit(path, from.cookie)
    const headers = { origin: from.origin ?? base, 'x-real-ip': from.address ?? '198.51.100.1', ...(from.cookie ? { cookie: from.cookie } : {}) }
    const response = await fetch(`${base}${path}`, { method: 'POST', headers, body: formIn(page, which, typed), redirect: 'manual' })
    const [kept = ''] = response.headers.getSetCookie().filter((cookie) => cookie.startsWith(`${sessionCookie}=`))
    return { status: response.status, kept, cookie: kept.split(';')[0], to: response.headers.get('location'), page: await response.text() }
  }
  const bar = async (cookie = '', path = '/vi') => barOf((await visit(path, cookie)).page)
  try {
    await answers(`${base}/healthz`)
    const anonymous = await visit('/vi')
    expect([anonymous.status, barOf(anonymous.page).includes('Dùng thử ngay'), forms.bar(anonymous.page).includes('aria-pressed="')]).toEqual([200, true, false])

    const buyer = await send('/vi', 'bar', { do: 'buyer' })
    expect(buyer.status).toBe(200)
    expect(buyer.kept).toMatch(new RegExp(`^${sessionCookie}=[\\w-]{43}\\.\\d{10}\\.[\\w-]{43}; Path=/; Expires=[^;]+; Secure; HttpOnly; SameSite=lax$`, 'i'))
    expect(Math.abs(Date.parse(/Expires=([^;]+)/i.exec(buyer.kept)![1]) - Date.now() - 24 * 3_600_000)).toBeLessThan(120_000)
    expect(barOf(buyer.page)).toContain('Bạn là Người mua thử')
    const asBuyer = await visit('/vi', buyer.cookie)
    expect([barOf(asBuyer.page).includes('Bạn là Người mua thử'), /private|no-store/.test(asBuyer.cache), /public|s-maxage/.test(asBuyer.cache)], asBuyer.cache).toEqual([true, true, false])

    const seller = await send('/vi/c/thu-cong', 'bar', { do: 'seller' }, { cookie: buyer.cookie })
    expect([seller.status, seller.cookie === buyer.cookie, barOf(seller.page).includes('Bạn là Người bán thử')]).toEqual([200, false, true])
    expect(await bar(buyer.cookie)).toContain('Dùng thử ngay')
    expect(await bar(seller.cookie, '/en/p/non-la-co-dan-tay')).toContain('You are Người bán thử')

    const account = { name: 'Tên Riêng Của Tôi', email: 'rieng@chomay.example', password: 'mật khẩu dài 12', locale: 'vi' }
    const registered = await send('/vi/register', 'account', account, { cookie: seller.cookie })
    expect([registered.status, new URL(registered.to ?? '/none', base).pathname, registered.cookie === seller.cookie]).toEqual([303, '/vi', false])
    const other = await send('/vi', 'bar', { do: 'admin' }, { address: '198.51.100.2' })
    for (let turn = 0; turn < 2; turn++) {
      expect(await bar(registered.cookie), 'mine').toContain('Bạn là Tên Riêng Của Tôi')
      expect(await bar(other.cookie), 'another visitor').toContain('Bạn là Quản trị thử')
      expect(await bar(), 'nobody').toContain('Dùng thử ngay')
      expect((await visit('/vi', other.cookie)).page + (await visit('/vi')).page).not.toContain('Tên Riêng')
    }

    const taken = await send('/vi/register', 'account', account, { cookie: registered.cookie })
    expect([taken.status, taken.kept, taken.page.includes('Email này đã có tài khoản trong bản demo của bạn.')]).toEqual([200, '', true])
    const elsewhere = await send('/vi/sign-in', 'account', account, { cookie: other.cookie })
    const wrong = await send('/vi/sign-in', 'account', { ...account, password: 'sai mật khẩu' }, { cookie: registered.cookie })
    const unknown = await send('/vi/sign-in', 'account', { ...account, email: 'khong-co@chomay.example' }, { cookie: registered.cookie })
    const line = 'Email hoặc mật khẩu không đúng.'
    expect([elsewhere, wrong, unknown].map((answer) => [answer.status, answer.kept, answer.page.includes(line)])).toEqual(Array(3).fill([200, '', true]))
    const out = await send('/vi', 'bar', { do: 'sign-out' }, { cookie: registered.cookie })
    expect(barOf(out.page)).toContain('Bạn chưa đăng nhập')
    const back = await send('/vi/sign-in', 'account', account, { cookie: out.cookie })
    expect([back.status, new URL(back.to ?? '/none', base).pathname, await bar(back.cookie, '/en')]).toEqual([303, '/vi', expect.stringContaining('You are Tên Riêng Của Tôi')])

    for (const origin of ['https://evil.example', 'null']) {
      const forged = await send('/vi', 'bar', { do: 'buyer' }, { origin, address: '198.51.100.3' })
      expect([forged.status >= 400, forged.kept], origin).toEqual([true, ''])
    }
    for (const input of [{ do: "buyer' or 1=1 --" }, { do: '' }, { do: 'x'.repeat(5000) }]) {
      const refused = await send('/vi', 'bar', input, { address: '198.51.100.3' })
      expect([refused.status, refused.kept, barOf(refused.page).includes('Chưa làm được việc này.')]).toEqual([200, '', true])
    }
    for (const page of ['/vi/sign-in', '/en/register', '/vi/register?next=//evil.example&email[]=1'])
      expect((await visit(page)).status, page).toBe(200)

    for (let made = 1; made <= 5; made++) expect((await send('/vi', 'bar', { do: 'buyer' }, { address: '198.51.100.4' })).kept, `sandbox ${made}`).not.toBe('')
    const full = await send('/vi', 'bar', { do: 'buyer' }, { address: '198.51.100.4' })
    expect([full.status, full.kept, barOf(full.page).includes('Từ mạng của bạn đã mở đủ số bản demo cho lúc này.')]).toEqual([200, '', true])

    const gone = await send('/vi', 'bar', { do: 'start-over' }, { cookie: back.cookie })
    expect(gone.kept).toMatch(new RegExp(`^${sessionCookie}=; Path=/; Expires=Thu, 01 Jan 1970 00:00:00 GMT; Secure; HttpOnly; SameSite=lax$`, 'i'))
    expect([barOf(gone.page).includes('Dùng thử ngay'), (await bar(back.cookie)).includes('Dùng thử ngay')]).toEqual([true, true])
    expect(complaints).not.toMatch(/Failed query|demo: resting|rieng@chomay|mật khẩu dài|198\.51\.100/)
    for (const cookie of [buyer, seller, registered, other, back]) expect(complaints).not.toContain(cookie.cookie.split('=')[1])
  } finally {
    app.kill()
  }
})
