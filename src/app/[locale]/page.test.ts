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
    stdio: 'ignore',
  })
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
  } finally {
    app.kill()
  }
})
