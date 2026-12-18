import { browser } from './cdp.mjs'

const chromium = await browser()
try {
  await chromium.open('http://localhost:3104/styleguide', 1440, 900)
  const probe = async (selector) => {
    const point = await chromium.evaluate(`(() => { const e = document.querySelector(${JSON.stringify(selector)}); e.scrollIntoView({ block: 'center' }); const r = e.getBoundingClientRect(); return { x: Math.round(r.x + r.width / 2), y: Math.round(r.y + r.height / 2) } })()`)
    await chromium.send('Input.dispatchMouseEvent', { type: 'mouseMoved', ...point })
    await new Promise((done) => setTimeout(done, 300))
    return chromium.evaluate(`(() => { const e = document.querySelector(${JSON.stringify(selector)}); const s = getComputedStyle(e); return JSON.stringify({ text: e.textContent, hover: e.matches(':hover'), background: s.backgroundColor, colour: s.color, cursor: s.cursor, disabled: e.disabled, ariaDisabled: e.getAttribute('aria-disabled') }) })()`)
  }
  console.log('pending button under the pointer:', await probe('main button[aria-busy=true]'))
  console.log('disabled button under the pointer:', await probe('main button:disabled'))
  console.log('stepper minus at its bound under the pointer:', await probe('main [role=group] button[aria-disabled=true]'))
  console.log('plain button under the pointer:', await probe('main button'))
} finally {
  await chromium.close()
}
