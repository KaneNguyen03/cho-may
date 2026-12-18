import { spawn } from 'node:child_process'
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const chrome = `${process.env.HOME}/.cache/ms-playwright/chromium_headless_shell-1255/chrome-headless-shell-linux-arm64/chrome-headless-shell`

export async function browser(port = 9333) {
  const profile = mkdtempSync(join(tmpdir(), 'cho-may-shots-'))
  const child = spawn(
    'nice',
    ['-n', '19', chrome, `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`, '--no-sandbox', '--blink-settings=primaryHoverType=2,availableHoverTypes=2,primaryPointerType=4,availablePointerTypes=4', '--hide-scrollbars', '--force-device-scale-factor=1', '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost, EXCLUDE 127.0.0.1', 'about:blank'],
    { stdio: 'ignore' },
  )
  let target
  for (let attempt = 0; attempt < 50 && !target; attempt += 1) {
    await new Promise((done) => setTimeout(done, 200))
    target = await fetch(`http://127.0.0.1:${port}/json/list`)
      .then((answer) => answer.json())
      .then((list) => list.find((entry) => entry.type === 'page'))
      .catch(() => undefined)
  }
  const socket = new WebSocket(target.webSocketDebuggerUrl)
  await new Promise((done) => socket.addEventListener('open', done, { once: true }))
  const waiting = new Map()
  const listeners = new Set()
  let last = 0
  socket.addEventListener('message', ({ data }) => {
    const message = JSON.parse(data)
    if (message.id) {
      const { resolve, reject } = waiting.get(message.id)
      waiting.delete(message.id)
      if (message.error) reject(new Error(JSON.stringify(message.error)))
      else resolve(message.result)
    } else for (const listener of listeners) listener(message)
  })
  const send = (method, params = {}) =>
    new Promise((resolve, reject) => {
      last += 1
      waiting.set(last, { resolve, reject })
      socket.send(JSON.stringify({ id: last, method, params }))
    })
  const once = (method) =>
    new Promise((done) => {
      const listener = (message) => {
        if (message.method !== method) return
        listeners.delete(listener)
        done(message.params)
      }
      listeners.add(listener)
    })
  await send('Page.enable')
  await send('Runtime.enable')
  await send('DOM.enable')
  await send('CSS.enable')

  const evaluate = async (expression) => {
    const { result, exceptionDetails } = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true })
    if (exceptionDetails) throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text)
    return result.value
  }
  const open = async (url, width, height) => {
    await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: width < 600 })
    const loaded = once('Page.loadEventFired')
    await send('Page.navigate', { url })
    await loaded
    await evaluate(`(async () => {
      for (const image of document.images) image.loading = 'eager'
      await document.fonts.ready
      await Promise.all([...document.images].map((image) => image.decode().catch(() => undefined)))
      return document.fonts.size
    })()`)
  }
  const shot = async (file, clip) => {
    const { data } = await send('Page.captureScreenshot', {
      format: 'png',
      captureBeyondViewport: Boolean(clip),
      ...(clip ? { clip: { ...clip, scale: 1 } } : {}),
    })
    writeFileSync(file, Buffer.from(data, 'base64'))
    return file
  }
  const fullPage = async (file) => {
    const size = await evaluate('({ width: document.documentElement.clientWidth, height: document.documentElement.scrollHeight })')
    return shot(file, { x: 0, y: 0, ...size })
  }
  const box = (selector, pad = 0) =>
    evaluate(`(() => {
      const r = document.querySelector(${JSON.stringify(selector)}).getBoundingClientRect()
      return { x: Math.max(0, r.x + scrollX - ${pad}), y: Math.max(0, r.y + scrollY - ${pad}), width: r.width + ${2 * pad}, height: r.height + ${2 * pad} }
    })()`)
  const close = async () => {
    socket.close()
    child.kill()
  }
  return { send, once, evaluate, open, shot, fullPage, box, close, pid: child.pid }
}
