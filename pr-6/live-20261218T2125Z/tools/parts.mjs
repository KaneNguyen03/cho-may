import { join } from 'node:path'
import { browser } from './cdp.mjs'

const [out, width, height, ...selectors] = process.argv.slice(2)
const chromium = await browser()
try {
  await chromium.open('http://localhost:3104/styleguide', Number(width), Number(height))
  for (const [index, selector] of selectors.entries()) {
    console.log(await chromium.shot(join(out, `part-${width}-${index + 1}.png`), await chromium.box(selector, 12)), selector)
  }
} finally {
  await chromium.close()
}
