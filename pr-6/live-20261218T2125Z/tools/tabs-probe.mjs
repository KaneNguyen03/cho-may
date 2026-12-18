import { browser } from './cdp.mjs'

const chromium = await browser()
try {
  for (const width of [390, 1440]) {
    await chromium.open('http://localhost:3104/styleguide', width, 900)
    console.log(width, await chromium.evaluate(`(() => {
      const list = document.querySelector('nav[aria-label="Đơn hàng theo trạng thái"] ul')
      const style = getComputedStyle(list)
      const last = list.lastElementChild.getBoundingClientRect()
      const box = list.getBoundingClientRect()
      list.scrollLeft = 9999
      const lastAfter = list.lastElementChild.getBoundingClientRect()
      return JSON.stringify({ mask: style.maskImage || style.webkitMaskImage, client: list.clientWidth, scroll: list.scrollWidth, lastRightBefore: Math.round(last.right - box.left), lastRightAtEnd: Math.round(lastAfter.right - box.left), fadeFrom: list.clientWidth - 64 })
    })()`))
    if (width === 390) { console.log(await chromium.shot(process.argv[2], await chromium.box('nav[aria-label="Đơn hàng theo trạng thái"]', 12))); await chromium.evaluate(`document.querySelector('nav[aria-label="Đơn hàng theo trạng thái"] ul').scrollLeft = 0`); console.log(await chromium.shot(process.argv[2].replace('at-end', 'at-rest'), await chromium.box('nav[aria-label="Đơn hàng theo trạng thái"]', 12))) }
  }
} finally {
  await chromium.close()
}
