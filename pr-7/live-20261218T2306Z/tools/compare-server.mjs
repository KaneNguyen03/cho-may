import { createReadStream, existsSync } from 'node:fs'
import { createServer } from 'node:http'
import { basename, join } from 'node:path'

const [, , looks, ours, port = '3106'] = process.argv
const folders = { a: looks, b: ours }

const page = (left, right, width, leftLabel, rightLabel) => `<!doctype html><meta charset="utf-8">
<style>
  body { margin: 0; padding: 24px; background: #2b2118; font: 600 20px/1.4 system-ui, sans-serif; color: #f8f2e6; }
  main { display: flex; gap: 24px; align-items: flex-start; }
  figure { margin: 0; }
  figcaption { padding: 0 0 12px; }
  img { display: block; width: ${width}px; height: auto; }
</style>
<main>
  <figure><figcaption>${leftLabel}</figcaption><img src="/a/${left}"></figure>
  <figure><figcaption>${rightLabel}</figcaption><img src="/b/${right}"></figure>
</main>`

createServer((request, response) => {
  const url = new URL(request.url, 'http://localhost')
  if (url.pathname === '/compare') {
    const get = (name) => url.searchParams.get(name) ?? ''
    response.setHeader('content-type', 'text/html; charset=utf-8')
    response.end(page(basename(get('left')), basename(get('right')), Number(get('width')), get('leftLabel'), get('rightLabel')))
    return
  }
  const [, folder, name] = url.pathname.split('/')
  const file = folders[folder] && join(folders[folder], basename(name ?? ''))
  if (!file || !existsSync(file)) {
    response.statusCode = 404
    response.end('not found')
    return
  }
  response.setHeader('content-type', file.endsWith('.png') ? 'image/png' : 'image/jpeg')
  createReadStream(file).pipe(response)
}).listen(Number(port), '127.0.0.1', () => console.log(`compare server on http://127.0.0.1:${port}`))
