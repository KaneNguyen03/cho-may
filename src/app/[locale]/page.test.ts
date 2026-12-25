import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { type AddressInfo, createServer } from 'node:net'
import { expect, test } from 'vitest'

const notBuilt = !process.env.BUILT_APP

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
    const listed = (page: string) => new Set(page.match(/href="\/vi\/p\/[^"]+"/g)).size
    const shop = await fetch(`${base}/vi/shop/may-tre-la`)
    expect([shop.status, listed(await shop.text())]).toEqual([200, 8])
    for (const address of ['/vi/c/thu-cong?sort=price-asc&price=100-300', '/en/shop/may-tre-la?page=2', '/vi/c/dac-san?page=x&sort=%00&price[]=1']) {
      const response = await fetch(`${base}${address}`)
      expect([response.status, (await response.text()).includes('/p/')], address).toEqual([200, true])
    }
    const product = await fetch(`${base}/vi/p/non-la-co-dan-tay`)
    expect([product.status, (await product.text()).includes('Nón lá')]).toEqual([200, true])
    const unknown = ['/vi/c/khong-co', '/vi/shop/khong-co?page=2', '/en/p/khong-co', '/vi/p/%27%20or%201%3D1--', '/vi/gio-hang/la']
    for (const address of unknown) {
      const response = await fetch(`${base}${address}`)
      const title = address.startsWith('/en') ? 'This page is not here' : 'Không tìm thấy trang này'
      const page = await response.text()
      expect([response.status, page.includes(`${title}</h1>`), page.includes('__next_error__')], address).toEqual([200, true, false])
    }
    expect((await fetch(`${base}/fr/p/non-la-co-dan-tay`)).status).toBeLessThan(500)
    await new Promise((wait) => setTimeout(wait, 2000))
    expect(complaints).not.toContain('Failed query')
  } finally {
    app.kill()
  }
})
