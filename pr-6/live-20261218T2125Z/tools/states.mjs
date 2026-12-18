import { join } from 'node:path'
import { browser } from './cdp.mjs'

const [out, url = 'http://localhost:3104/styleguide'] = process.argv.slice(2)
const settle = () => new Promise((done) => setTimeout(done, 260))

const focusable = {
  'focus-button': 'main button',
  'focus-field': 'main input',
  'focus-search': 'header input[type=search]',
  'focus-search-submit': 'header button',
  'focus-select': 'main select',
  'focus-checkbox': 'main input[type=checkbox]',
  'focus-radio': 'main input[type=radio]',
  'focus-stepper-at-its-bound': 'main [role=group] button[aria-disabled=true]',
  'focus-pending-button': 'main button[aria-busy=true]',
  'focus-language-switch': 'main header nav a[lang=en]',
  'focus-product-card': 'main a.group.block',
  'focus-deal-card-on-pine': '.bg-pine a',
  'focus-category-chip': 'main a.w-20',
  'focus-breadcrumb': 'nav[aria-label="Đường dẫn"] a',
  'focus-tab': 'nav[aria-label="Đơn hàng theo trạng thái"] li + li a',
  'focus-pagination': 'nav[aria-label^="Phân trang"] a',
  'focus-footer-link': 'footer a',
}

const chromium = await browser()
try {
  await chromium.open(url, 390, 844)
  for (const type of ['keyDown', 'keyUp']) await chromium.send('Input.dispatchKeyEvent', { type, key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9 })
  for (const [name, selector] of Object.entries(focusable)) {
    await chromium.evaluate(`document.querySelector(${JSON.stringify(selector)}).focus()`)
    await settle()
    console.log(await chromium.shot(join(out, `${name}-phone-390x844.png`), await chromium.box(selector, 14)))
  }

  await chromium.open(url, 1440, 900)
  console.log('headless (hover: hover) before emulation:', await chromium.evaluate('matchMedia("(hover: hover)").matches'))
  await chromium.send('Emulation.setEmulatedMedia', { features: [{ name: 'hover', value: 'hover' }, { name: 'pointer', value: 'fine' }] })
  const hovered = { 'hover-product-card': 'main a.group.block', 'hover-button': 'main button', 'hover-quiet-button': 'main button.underline', 'hover-category-chip': 'main a.w-20' }
  for (const [name, selector] of Object.entries(hovered)) {
    const point = await chromium.evaluate(`(() => {
      const element = document.querySelector(${JSON.stringify(selector)})
      element.scrollIntoView({ block: 'center' })
      const r = element.getBoundingClientRect()
      return { x: r.x + r.width / 2, y: r.y + r.height - 30 }
    })()`)
    await chromium.send('Input.dispatchMouseEvent', { type: 'mouseMoved', ...point })
    await settle()
    console.log(await chromium.shot(join(out, `${name}-desktop-1440x900.png`), await chromium.box(selector, 14)))
  }
} finally {
  await chromium.close()
}
