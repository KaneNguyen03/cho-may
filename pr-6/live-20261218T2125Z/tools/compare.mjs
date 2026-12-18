import { join } from 'node:path'
import { browser } from './cdp.mjs'

const [out] = process.argv.slice(2)
const chromium = await browser()
try {
  await chromium.open('http://localhost:3105/compare.html', 1600, 900)
  const names = await chromium.evaluate('[...document.querySelectorAll("figure")].map((figure) => figure.id)')
  for (const name of names) {
    const clip = await chromium.box(`#${name}`)
    console.log(await chromium.shot(join(out, `look-a-beside-${name}.png`), clip))
  }
} finally {
  await chromium.close()
}
