import { browser } from './cdp.mjs'

const chromium = await browser()
const requests = []
const problems = []
try {
  await chromium.send('Network.enable')
  await chromium.send('Log.enable')
  const watch = async (method, keep) => {
    for (;;) keep(await chromium.once(method))
  }
  watch('Network.requestWillBeSent', ({ request }) => requests.push(request.url))
  watch('Network.loadingFailed', ({ errorText, blockedReason }) => problems.push(`failed: ${errorText} ${blockedReason ?? ''}`))
  watch('Log.entryAdded', ({ entry }) => entry.level === 'error' && problems.push(`console: ${entry.text}`))
  watch('Runtime.exceptionThrown', ({ exceptionDetails }) => problems.push(`exception: ${exceptionDetails.text}`))
  for (const [width, height] of [[390, 844], [1440, 900]]) {
    await chromium.open('http://localhost:3104/styleguide', width, height)
    await new Promise((done) => setTimeout(done, 1500))
  }
  const origins = [...new Set(requests.map((url) => new URL(url).origin))]
  const kinds = (ending) => new Set(requests.filter((url) => url.split('?')[0].endsWith(ending))).size
  console.log(`requests: ${requests.length}; origins: ${origins.join(', ')}; font files: ${kinds('.woff2')}; photographs: ${kinds('.jpg')}`)
  console.log(`problems: ${problems.length}`)
  for (const problem of problems) console.log(`  ${problem}`)
} finally {
  await chromium.close()
}
