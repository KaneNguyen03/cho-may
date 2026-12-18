import { spawn } from 'node:child_process'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const [, , url, out, width, height, mode = 'viewport', scale = '1', lang = 'vi'] = process.argv
const chrome = process.env.CHROME ?? `${process.env.HOME}/.cache/ms-playwright/chromium-1255/chrome-linux-arm64/chrome`
const profile = await mkdtemp(join(tmpdir(), 'cm-chrome-'))
const browser = spawn(
  'nice',
  ['-n', '19', chrome, '--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`, '--no-first-run',
    '--no-sandbox', '--hide-scrollbars', '--force-color-profile=srgb', `--lang=${lang}`, 'about:blank'],
  { stdio: ['ignore', 'ignore', 'pipe'] },
)
const browserWs = await new Promise((resolve, reject) => {
  browser.stderr.on('data', (data) => {
    const found = /ws:\/\/[^\s]+/.exec(String(data))
    if (found) resolve(found[0])
  })
  browser.on('exit', () => reject(new Error('chrome exited')))
})
const port = new URL(browserWs).port
const pages = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()
const socket = new WebSocket(pages.find((page) => page.type === 'page').webSocketDebuggerUrl)
await new Promise((resolve) => socket.addEventListener('open', resolve, { once: true }))
let id = 0
const waiting = new Map()
const events = []
socket.addEventListener('message', ({ data }) => {
  const message = JSON.parse(data)
  if (message.id && waiting.has(message.id)) {
    const { resolve, reject } = waiting.get(message.id)
    waiting.delete(message.id)
    if (message.error) reject(new Error(JSON.stringify(message.error)))
    else resolve(message.result)
  } else if (message.method) events.push(message)
})
const send = (method, params = {}) =>
  new Promise((resolve, reject) => {
    waiting.set(++id, { resolve, reject })
    socket.send(JSON.stringify({ id, method, params }))
  })
const evaluate = async (expression) =>
  (await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true })).result.value
const settle = () =>
  evaluate(`Promise.race([new Promise((done) => setTimeout(done, 15000)), document.fonts.ready.then(() => Promise.all([...document.images].map((image) => image.complete ? 0 :
    new Promise((done) => { image.onload = image.onerror = done }))))]).then(() => new Promise((done) => setTimeout(done, 1200)))`)

const metrics = { width: Number(width), height: Number(height), deviceScaleFactor: Number(scale), mobile: Number(width) < 600 }
await send('Page.enable')
await send('Runtime.enable')
await send('Emulation.setDeviceMetricsOverride', metrics)
await send('Page.navigate', { url })
for (let tries = 0; tries < 100 && !events.some((event) => event.method === 'Page.loadEventFired'); tries++) {
  await new Promise((done) => setTimeout(done, 100))
}
if (mode === 'full') {
  await evaluate('document.fonts.ready.then(() => true)')
  const full = await evaluate('document.documentElement.scrollHeight')
  await send('Emulation.setDeviceMetricsOverride', { ...metrics, height: full })
}
await settle()
const unloaded = await evaluate('[...document.images].filter((image) => !image.complete || image.naturalWidth === 0).map((image) => image.src)')
const probe = process.env.PROBE ? await evaluate(process.env.PROBE) : undefined
const shot = await send('Page.captureScreenshot', out.endsWith('.jpg') ? { format: 'jpeg', quality: 82, captureBeyondViewport: mode === 'full' } : { format: 'png', captureBeyondViewport: mode === 'full' })
await writeFile(out, Buffer.from(shot.data, 'base64'))
const problems = events
  .filter((event) => event.method === 'Runtime.exceptionThrown' || (event.method === 'Runtime.consoleAPICalled' && ['error', 'warning'].includes(event.params.type)))
  .map((event) => JSON.stringify(event.params).slice(0, 400))
console.log(JSON.stringify({ out, url, width, height, mode, unloaded, problems, probe }))
socket.close()
browser.kill()
await new Promise((done) => setTimeout(done, 300))
await rm(profile, { recursive: true, force: true })
