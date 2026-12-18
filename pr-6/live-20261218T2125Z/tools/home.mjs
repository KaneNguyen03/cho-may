import { join } from 'node:path'
import { browser } from './cdp.mjs'

const [out, url = 'http://localhost:3104/'] = process.argv.slice(2)
const chromium = await browser()
try {
  for (const [name, width, height] of [['phone', 390, 844], ['desktop', 1440, 900]]) {
    await chromium.open(url, width, height)
    console.log(await chromium.shot(join(out, `home-${name}-${width}x${height}.png`)))
  }
} finally {
  await chromium.close()
}
