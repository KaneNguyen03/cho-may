import { browser } from './cdp.mjs'

const chromium = await browser()
try {
  await chromium.open('http://localhost:3104/styleguide', 1440, 900)
  await chromium.send('Emulation.setEmulatedMedia', { features: [{ name: 'hover', value: 'hover' }, { name: 'pointer', value: 'fine' }] })
  const point = await chromium.evaluate(`(() => { const e = document.querySelector('main button'); e.scrollIntoView({ block: 'center' }); const r = e.getBoundingClientRect(); return { x: Math.round(r.x + r.width / 2), y: Math.round(r.y + r.height / 2) } })()`)
  await chromium.send('Input.dispatchMouseEvent', { type: 'mouseMoved', ...point })
  await new Promise((done) => setTimeout(done, 300))
  console.log(JSON.stringify(point), await chromium.evaluate(`JSON.stringify({ media: matchMedia('(hover: hover)').matches, hover: document.querySelector('main button').matches(':hover'), under: document.elementFromPoint(${point.x}, ${point.y})?.textContent, bg: getComputedStyle(document.querySelector('main button')).backgroundColor })`))
} finally {
  await chromium.close()
}
