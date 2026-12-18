import { execFileSync, spawnSync } from 'node:child_process'
import { readFileSync, writeFileSync } from 'node:fs'

const css = 'src/app/globals.css'
const tokens = 'src/app/globals.test.ts'
const controls = 'src/ui/controls.test.tsx'
const content = 'src/ui/content.test.tsx'
const page = 'src/app/styleguide/page.test.tsx'

const breaks = [
  ['contrast: brick lightened', css, '--color-brick: #9b2c1f;', '--color-brick: #c96a5e;', tokens],
  ['contrast: ochre ring darkened towards pine', css, '--color-ochre: #e2b13c;', '--color-ochre: #3f6b52;', tokens],
  ['type token: 17 px becomes 18 px', css, '--text-lg: 1.0625rem;', '--text-lg: 1.125rem;', tokens],
  ['shape token: a third corner radius', css, '--radius-md: 0.375rem;', '--radius-md: 0.375rem;\n  --radius-lg: 0.75rem;', tokens],
  ['tap target utility shrunk to 40 px', css, 'min-height: 2.75rem;', 'min-height: 2.5rem;', tokens],
  ['focus ring thinned to 2 px', css, 'outline: 3px solid var(--color-pine);', 'outline: 2px solid var(--color-pine);', tokens],
  ['button: pending no longer locks it', 'src/ui/Button.tsx', 'disabled={disabled || pending}', 'disabled={disabled}', controls],
  ['field: error no longer marks the input invalid', 'src/ui/Field.tsx', "'aria-invalid': error ? true : undefined,", "'aria-invalid': undefined,", controls],
  ['stepper: value no longer kept inside its bounds', 'src/ui/QuantityStepper.tsx', 'const value = Math.min(Math.max(chosen, min), max)', 'const value = chosen', controls],
  ['stepper: minus stays enabled at the bottom', 'src/ui/QuantityStepper.tsx', 'disabled={disabled || value <= min}', 'disabled={disabled}', controls],
  ['stepper: plus stays enabled at the top', 'src/ui/QuantityStepper.tsx', 'disabled={disabled || value >= max}', 'disabled={disabled}', controls],
  ['price: no longer written in đồng', 'src/ui/Price.tsx', "{ style: 'currency', currency: 'VND' }", '{}', content],
  ['deal card: percentage rounded down', 'src/ui/DealCard.tsx', 'Math.round((1 - vnd / was.vnd) * 100)', 'Math.floor((1 - vnd / was.vnd) * 100)', content],
  ['header: cart badge shown at zero', 'src/ui/Header.tsx', '{cartCount > 0 && (', '{cartCount >= 0 && (', content],
  ['pagination: links back from page 1', 'src/ui/Pagination.tsx', 'to >= 1 && to <= pages', 'to >= 0 && to <= pages', content],
  ['tabs: current tab no longer marked', 'src/ui/Tabs.tsx', "aria-current={tab.current ? 'page' : undefined}", 'aria-current={undefined}', content],
  ['alert: an error is no longer announced', 'src/ui/Alert.tsx', "role: 'alert'", "role: 'status'", content],
  ['stars: filled by rounding up', 'src/ui/Stars.tsx', 'Math.round(value)', 'Math.ceil(value)', content],
  ['tap target: taken off the tabs', 'src/ui/Tabs.tsx', 'className="tap inline-flex', 'className="inline-flex', page],
  ['tap target: taken off the checkbox label', 'src/ui/Choice.tsx', 'className="tap inline-flex', 'className="inline-flex', page],
  ['focus ring: hidden on every button', 'src/ui/Button.tsx', "'tap inline-flex", "'tap outline-none inline-flex", page],
  ['a photo without alt text', 'src/ui/CategoryChip.tsx', 'alt=""', '', page],
]

let missed = 0
for (const [rule, file, from, to, test] of breaks) {
  const original = readFileSync(file, 'utf8')
  if (!original.includes(from)) throw new Error(`${file} does not contain: ${from}`)
  writeFileSync(file, original.replace(from, to))
  const run = spawnSync('npx', ['--no-install', 'vitest', 'run', test], { encoding: 'utf8' })
  writeFileSync(file, original)
  const failures = [...`${run.stdout}${run.stderr}`.matchAll(/^\s*(?:×|FAIL)\s+(.*)$/gm)].map(([, line]) => line.trim())
  const caught = run.status !== 0 && failures.length > 0
  if (!caught) missed += 1
  console.log(`${caught ? 'CAUGHT' : 'MISSED'}  ${rule}  (${file})`)
  for (const line of [...new Set(failures)].slice(0, 3)) console.log(`          ${line.slice(0, 150)}`)
}
console.log(`\n${breaks.length - missed} of ${breaks.length} breaks caught`)
console.log(execFileSync('git', ['status', '--short']).toString() || 'working tree clean after the run')
process.exitCode = missed ? 1 : 0
