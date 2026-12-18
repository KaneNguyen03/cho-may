import { browser } from './cdp.mjs'

const [file, url, width = '1524', height = '900'] = process.argv.slice(2)
const chromium = await browser()
try {
  await chromium.open(url, Number(width), Number(height))
  console.log(await chromium.fullPage(file))
} finally {
  await chromium.close()
}
