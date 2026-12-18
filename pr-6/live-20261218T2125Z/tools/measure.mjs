import { browser } from './cdp.mjs'

const [url = 'http://localhost:3104/styleguide'] = process.argv.slice(2)

const sizes = `(() => {
  const name = (c) => (c.getAttribute('aria-label') || c.labels?.[0]?.textContent || c.textContent || c.name || '').trim().slice(0, 40)
  return [...document.querySelectorAll('a[href], button, input:not([type=hidden]), select')].map((control) => {
    const target = control.matches('[type=checkbox], [type=radio]') ? control.closest('label') : control
    const { width, height } = target.getBoundingClientRect()
    return { tag: control.tagName.toLowerCase(), name: name(control), width: Math.round(width * 10) / 10, height: Math.round(height * 10) / 10 }
  })
})()`

const focused = `(() => {
  const control = document.activeElement
  if (!control || control === document.body) return null
  const ring = (element) => {
    const style = getComputedStyle(element)
    return { style: style.outlineStyle, width: style.outlineWidth, colour: style.outlineColor, offset: style.outlineOffset }
  }
  const own = ring(control)
  const frame = control.closest('form[role=search]')
  const shown = own.style === 'none' && frame ? ring(frame) : own
  const insideItself = parseFloat(getComputedStyle(control).outlineOffset) < 0
  const pine = 'rgb(30, 74, 59)'
  const onPine = Boolean(control.parentElement.closest('.bg-pine')) || (insideItself && getComputedStyle(control).backgroundColor === pine)
  return {
    wanted: onPine ? 'rgb(226, 177, 60)' : pine,
    onPine,
    tag: control.tagName.toLowerCase(),
    name: (control.getAttribute('aria-label') || control.labels?.[0]?.textContent || control.textContent || '').trim().slice(0, 40),
    visible: control.matches(':focus-visible'),
    ...shown,
  }
})()`

const reachable = `[...document.querySelectorAll('a[href], button, input:not([type=hidden]), select')].filter((c) => !c.disabled && !(c.type === 'radio' && !c.checked)).length`

const chromium = await browser()
let failed = false
try {
  for (const [width, height] of [[390, 844], [1440, 900]]) {
    await chromium.open(url, width, height)
    const controls = await chromium.evaluate(sizes)
    const small = controls.filter((control) => control.width < 44 || control.height < 44)
    const least = (side) => Math.min(...controls.map((control) => control[side]))
    console.log(`\n${width} x ${height}: ${controls.length} controls; smallest width ${least('width')} px, smallest height ${least('height')} px; under 44 x 44: ${small.length}`)
    for (const control of small) console.log(`  SMALL ${JSON.stringify(control)}`)

    const stops = []
    for (let presses = 0; presses < 300; presses += 1) {
      for (const type of ['keyDown', 'keyUp']) await chromium.send('Input.dispatchKeyEvent', { type, key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9 })
      await new Promise((settled) => setTimeout(settled, 220))
      const stop = await chromium.evaluate(focused)
      if (!stop) break
      stops.push(stop)
    }
    const ringless = stops.filter((stop) => !stop.visible || stop.style !== 'solid' || stop.width !== '3px')
    const miscoloured = stops.filter((stop) => stop.colour !== stop.wanted)
    console.log(`${width} x ${height}: rings that fall on pine: ${stops.filter((stop) => stop.onPine).length}, all of them ochre: ${stops.filter((stop) => stop.onPine).every((stop) => stop.colour === 'rgb(226, 177, 60)')}; rings of the wrong colour for their ground: ${miscoloured.length}`)
    for (const stop of miscoloured) console.log(`  WRONG COLOUR ${JSON.stringify(stop)}`)
    const expected = await chromium.evaluate(reachable)
    const colours = [...new Set(stops.map((stop) => stop.colour))].map(
      (colour) => `${colour} on ${stops.filter((stop) => stop.colour === colour).length}`,
    )
    console.log(`${width} x ${height}: Tab reaches ${stops.length} controls of ${expected} enabled; without a 3 px solid ring: ${ringless.length}; ring colours: ${colours.join(' | ')}`)
    for (const stop of ringless) console.log(`  NO RING ${JSON.stringify(stop)}`)
    const sideways = await chromium.evaluate('document.documentElement.scrollWidth - document.documentElement.clientWidth')
    console.log(`${width} x ${height}: sideways overflow ${sideways} px`)
    failed ||= small.length > 0 || ringless.length > 0 || miscoloured.length > 0 || stops.length !== expected || sideways > 0
  }
} finally {
  await chromium.close()
}
console.log(failed ? '\nFAILED' : '\nPASSED')
process.exitCode = failed ? 1 : 0
