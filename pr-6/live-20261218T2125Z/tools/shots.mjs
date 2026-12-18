import { join } from 'node:path'
import { browser } from './cdp.mjs'

const [out, url = 'http://localhost:3104/styleguide'] = process.argv.slice(2)
const sizes = [
  ['phone', 390, 844],
  ['desktop', 1440, 900],
]
const parts = {
  header: 'header',
  'product-card': 'main a.group.block',
  'deal-card': '.bg-pine a',
}

const chromium = await browser()
try {
  for (const [name, width, height] of sizes) {
    await chromium.open(url, width, height)
    const size = `${name}-${width}x${height}`
    console.log(await chromium.shot(join(out, `styleguide-${size}.png`)))
    console.log(await chromium.fullPage(join(out, `styleguide-${name}-full.png`)))
    for (const [part, selector] of Object.entries(parts)) {
      const clip = await chromium.box(selector, part === 'header' ? 0 : 8)
      console.log(await chromium.shot(join(out, `${part}-${size}.png`), clip), JSON.stringify(clip))
    }
    const overflow = await chromium.evaluate('document.documentElement.scrollWidth - document.documentElement.clientWidth')
    console.log(`${size}: sideways overflow ${overflow}px`)
  }
} finally {
  await chromium.close()
}
