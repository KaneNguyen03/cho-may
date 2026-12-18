import { join } from 'node:path'
import { browser } from './cdp.mjs'

const [out, width, height, step, url = 'http://localhost:3104/styleguide'] = process.argv.slice(2)
const chromium = await browser()
try {
  await chromium.open(url, Number(width), Number(height))
  const total = await chromium.evaluate('document.documentElement.scrollHeight')
  for (let y = 0, part = 1; y < total; y += Number(step), part += 1) {
    const clip = { x: 0, y, width: Number(width), height: Math.min(Number(step), total - y) }
    console.log(await chromium.shot(join(out, `slice-${width}-${String(part).padStart(2, '0')}.png`), clip))
  }
} finally {
  await chromium.close()
}
