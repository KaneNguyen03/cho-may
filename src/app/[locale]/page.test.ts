import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { type AddressInfo, createServer } from 'node:net'
import { expect, test } from 'vitest'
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
    env: { ...process.env, DATABASE_URL: 'postgres://127.0.0.1:9/out-of-reach' },
    stdio: ['ignore', 'ignore', 'pipe'],
  })
  let complaints = ''
  app.stderr.on('data', (chunk) => (complaints += chunk))
  try {
    await answers(`${base}/healthz`)
    expect((await fetch(`${base}/api/ready`)).status).toBe(503)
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
