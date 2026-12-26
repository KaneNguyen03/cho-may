import { spawn } from 'node:child_process'
import { mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const [base, out] = process.argv.slice(2)
const chrome = '/home/ubuntu/.cache/ms-playwright/chromium-1255/chrome-linux-arm64/chrome'
const profile = '/tmp/pr12-shots/profile2'
const sleep = (ms) => new Promise((done) => setTimeout(done, ms))
const say = (text) => console.log(`${new Date().toISOString().slice(11, 19)}Z ${text}`)
mkdirSync(out, { recursive: true })
rmSync(profile, { recursive: true, force: true })

const browser = spawn(chrome, ['--headless=new', '--no-sandbox', '--disable-gpu', '--hide-scrollbars', '--remote-debugging-port=0', `--user-data-dir=${profile}`, '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1', 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] })
const endpoint = await new Promise((found, failed) => {
  let heard = ''
  browser.stderr.on('data', (chunk) => {
    heard += chunk
    const at = /DevTools listening on (ws:\S+)/.exec(heard)
    if (at) found(at[1])
  })
  browser.on('exit', (code) => failed(new Error(`the browser stopped with ${code}: ${heard.slice(0, 400)}`)))
  setTimeout(() => failed(new Error('the browser did not start in 60 s')), 60_000)
})
const socket = new WebSocket(endpoint)
await new Promise((opened, failed) => Object.assign(socket, { onopen: opened, onerror: failed }))
let sent = 0
const waiting = new Map()
socket.onmessage = ({ data }) => {
  const message = JSON.parse(data)
  const asked = waiting.get(message.id)
  if (!asked) return
  waiting.delete(message.id)
  if (message.error) asked.failed(new Error(message.error.message))
  else asked.answered(message.result)
}
const ask = (method, params = {}, sessionId) =>
  new Promise((answered, failed) => {
    waiting.set(++sent, { answered, failed })
    socket.send(JSON.stringify({ id: sent, method, params, sessionId }))
  })

async function open(browserContextId) {
  let width = 390
  const { targetId } = await ask('Target.createTarget', { url: 'about:blank', browserContextId })
  const { sessionId } = await ask('Target.attachToTarget', { targetId, flatten: true })
  const page = (method, params) => ask(method, params, sessionId)
  await page('Page.enable')
  const size = async (screen) => {
    width = screen.width
    await page('Emulation.setDeviceMetricsOverride', { ...screen, deviceScaleFactor: screen.mobile ? 2 : 1 })
  }
  const read = async (expression) => {
    const { result, exceptionDetails } = await page('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true })
    if (exceptionDetails) throw new Error(`${exceptionDetails.text} ${exceptionDetails.exception?.description ?? ''}`)
    return result.value
  }
  const until = async (expression, what, ms = 60_000) => {
    for (const end = Date.now() + ms; Date.now() < end; await sleep(250)) if (await read(expression).catch(() => false)) return
    throw new Error(`timed out waiting for ${what}: ${await read('document.body.innerText.slice(0, 600)').catch(() => '')}`)
  }
  const go = async (path) => {
    await page('Page.bringToFront')
    await page('Page.navigate', { url: `${base}${path}` })
    await until('document.readyState === "complete" && !document.querySelector("main [aria-busy=true]")', path)
    await until('[...document.querySelectorAll("button")].every((button) => Object.keys(button).some((key) => key.startsWith("__reactFiber")))', `scripts on ${path}`)
  }
  const press = (label, within = 'document') =>
    read(`(() => { const all = [...${within}.querySelectorAll('button')]; const one = all.find((b) => b.getAttribute('aria-label') === ${JSON.stringify(label)} || b.textContent.trim() === ${JSON.stringify(label)}); if (!one) throw new Error('no button ' + ${JSON.stringify(label)}); one.click(); return true })()`)
  const cart = () => read(`[...document.querySelectorAll('header a[aria-label]')].at(-1)?.getAttribute('aria-label')`)
  const shot = async (name, full = true) => {
    await read(`(async () => { for (let y = 0; y < document.documentElement.scrollHeight; y += 500) { scrollTo(0, y); await new Promise((r) => setTimeout(r, 120)) } scrollTo(0, 0); await Promise.all([...document.images].map((i) => i.complete || new Promise((r) => { i.onload = i.onerror = r }))); await document.fonts.ready; return true })()`)
    if (!full) await read(`[...document.querySelectorAll('main')].find((each) => each.checkVisibility())?.querySelector('form')?.scrollIntoView({ block: 'center' })`)
    await sleep(400)
    const { cssContentSize } = await page('Page.getLayoutMetrics')
    const clip = full ? { clip: { x: 0, y: 0, width, height: Math.ceil(cssContentSize.height), scale: 1 }, captureBeyondViewport: true } : {}
    const { data } = await page('Page.captureScreenshot', { format: 'png', ...clip })
    writeFileSync(join(out, name), Buffer.from(data, 'base64'))
    const said = await read(`JSON.stringify({ title: document.title, cart: [...document.querySelectorAll('header a[aria-label]')].at(-1)?.getAttribute('aria-label'), account: document.querySelector('header nav a[href$="/sign-in"]')?.textContent, h1: document.querySelector('h1')?.textContent, scrollWidth: document.documentElement.scrollWidth, broken: [...document.images].filter((i) => !i.naturalWidth).length, images: document.images.length })`)
    say(`${name} (${width} x ${Math.ceil(cssContentSize.height)} css px): ${said}`)
  }
  return { read, until, go, press, cart, shot, size }
}

const phone = { width: 390, height: 844, mobile: true }
const desktop = { width: 1440, height: 900, mobile: false }
const header = (wanted) => `[...document.querySelectorAll('header a[aria-label]')].at(-1)?.getAttribute('aria-label') === '${wanted}'`
const shown = '[...document.querySelectorAll("main")].find((each) => each.checkVisibility())'
const first = `${shown}.querySelector("section li")`
const form = `${shown}.querySelector("form")`
const held = `${shown}.querySelector('form [role=status]:not(output)')?.textContent`
const lineCount = `${shown}.querySelectorAll('section[aria-labelledby^="gian-"] li').length`
try {
  const { browserContextId: mine } = await ask('Target.createBrowserContext')
  const p = await open(mine)
  await p.size(phone)
  const lines = () => p.read(`[...${shown}.querySelectorAll('section[aria-labelledby^="gian-"] li')].map((li) => li.querySelector('h3').textContent + ' x' + li.querySelector('output')?.textContent + ' = ' + [...li.querySelectorAll('p')].at(-1).textContent).join(' | ')`)
  const total = () => p.read(`${shown}.querySelector('section[aria-labelledby=tom-tat] b')?.textContent`)
  const report = async (what) => say(`${what}: ${await p.cart()}; ${await lines()}; subtotal ${await total()}`)
  const adds = [['/vi/p/non-la-co-dan-tay', 1], ['/vi/p/non-la-co-dan-tay', 2], ['/vi/p/den-long-lua-hoi-an', 3], ['/vi/p/hong-tra-bao-loc-200-g', 4]]
  for (const [path, count] of adds) {
    await p.go(path)
    await p.press('Thêm vào giỏ')
    await p.until(header(`Giỏ hàng, ${count} sản phẩm`), `the count after ${path}`)
  }
  say(`four taps on "Thêm vào giỏ", the first by a visitor with no session: "${await p.cart()}", the bar says "${await p.read('document.querySelector("aside b")?.textContent')}"`)
  await p.go('/vi/cart')
  await p.until(`${lineCount} === 3`, 'three lines')
  await report('the cart')
  await p.shot('cart-two-shops-phone-390x844.png')
  await p.press('Thêm một', first)
  await p.until(header('Giỏ hàng, 5 sản phẩm'), 'the count after one tap on the stepper')
  await report('after one tap on + of the first line')
  await p.press('Thêm một', first)
  await p.press('Thêm một', first)
  await p.until(header('Giỏ hàng, 7 sản phẩm'), 'the count after two quick taps')
  await report('after two quick taps on +')
  await p.press('Bớt một', first)
  await p.until(header('Giỏ hàng, 6 sản phẩm'), 'the count after one tap on -')
  await report('after one tap on -')
  await p.shot('cart-after-the-stepper-phone-390x844.png')
  await p.press('Xóa', first)
  await p.until(`${lineCount} === 2`, 'two lines after removing')
  await p.until(header('Giỏ hàng, 2 sản phẩm'), 'the count after removing')
  await report('after "Xóa" on the first line')
  say(`the focus after removing is on <${await p.read('document.activeElement?.tagName')}> "${await p.read('document.activeElement?.getAttribute("aria-label") ?? document.activeElement?.textContent?.slice(0, 40)')}"`)
  for (let turn = 1; turn <= 3; turn++) {
    await p.go('/vi/cart')
    await p.until(`${lineCount} === 2`, `two lines on reload ${turn}`)
  }
  await report('after three reloads')
  await p.go('/vi/p/hop-go-kham-xa-cu')
  for (let tap = 0; tap < 5; tap++) await p.press('Thêm một', form)
  say(`a product with 3 in stock: after five taps on + the stepper shows ${await p.read(`${form}.querySelector("output")?.textContent`)}`)
  await p.press('Thêm vào giỏ')
  await p.until(header('Giỏ hàng, 5 sản phẩm'), 'the count after adding all three')
  say(`with all 3 in the cart the buy box has ${await p.read(`${form}.querySelectorAll("button").length`)} buttons and says: ${await p.read(held)}`)
  await p.shot('product-all-in-cart-phone-390x844.png', false)
  await p.size(desktop)
  await p.go('/vi/cart')
  await p.until(`${lineCount} === 3`, 'three lines on the desktop')
  await p.shot('cart-two-shops-desktop-1440x900.png')
  await p.size(phone)
  await p.go('/vi/p/dau-tay-da-lat-500-g')
  await p.press('Thêm vào giỏ')
  await p.until(header('Giỏ hàng, 6 sản phẩm'), 'the count after one more product')
  await p.read(`document.querySelector('header a[href="/vi/cart"]').click()`)
  await p.until(`location.pathname === '/vi/cart' && ${lineCount} === 4`, 'the cart by the header link, without a reload, right after adding')
  await report('by the header link, without a reload, right after adding')
  say(`after that navigation the document holds ${await p.read('document.querySelectorAll("main").length')} main elements, ${await p.read('[...document.querySelectorAll("main")].filter((each) => each.checkVisibility()).length')} of them shown; the skip link's target is ${await p.read('document.getElementById("main").checkVisibility() ? "the page shown" : "a page that is hidden"')}`)
  await p.read(`${shown}.querySelector('section li h3 a').click()`)
  await p.until(`location.pathname.startsWith('/vi/p/') && (${held} ?? '').includes('đã có')`, 'the buy box after going to a product by a link')
  say(`on a product by the line's link, without a reload, the buy box says: ${await p.read(held)}`)
  const { browserContextId: nobodys } = await ask('Target.createBrowserContext')
  const n = await open(nobodys)
  await n.size(phone)
  await n.go('/vi/cart')
  say(`another browser, with no session, at the same time: "${await n.cart()}", ${await n.read(`document.querySelector('main .text-center p')?.textContent`)}`)
} finally {
  browser.kill()
  await sleep(500)
  rmSync(profile, { recursive: true, force: true })
}
