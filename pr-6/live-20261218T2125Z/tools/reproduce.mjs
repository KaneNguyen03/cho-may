import { execFileSync, spawnSync } from 'node:child_process'
import { readFileSync, writeFileSync } from 'node:fs'

const all = ['src/app', 'src/ui']
const breaks = [
  ['finding 1: the ochre ring rule on pine deleted', 'src/app/globals.css', /\n  \.bg-pine :focus-visible \{\n    outline-color: var\(--color-ochre\);\n  \}\n/, '\n'],
  ['finding 1: the ochre ring taken off the search button', 'src/ui/Header.tsx', ' focus-visible:outline-ochre', ''],
  ['finding 9: motion-safe taken off the button', 'src/ui/Button.tsx', 'motion-safe:transition-colors', 'transition-colors'],
  ['finding 9: motion-safe taken off the stepper', 'src/ui/QuantityStepper.tsx', 'motion-safe:transition-colors', 'transition-colors'],
  ['finding 9: motion-safe taken off the tabs', 'src/ui/Tabs.tsx', 'motion-safe:transition-colors', 'transition-colors'],
  ['finding 9: motion-safe taken off the category chip', 'src/ui/CategoryChip.tsx', 'motion-safe:transition-colors', 'transition-colors'],
  ['finding 9: a 19 px name written by hand', 'src/ui/ProductCard.tsx', 'text-lg/name', 'text-[19px]/name'],
  ['finding 9: a 3 px corner written by hand', 'src/ui/DealCard.tsx', 'w-full rounded-sm object-cover', 'w-full rounded-[3px] object-cover'],
]

let caughtCount = 0
for (const [rule, file, from, to] of breaks) {
  const original = readFileSync(file, 'utf8')
  const broken = original.replace(from, to)
  if (broken === original) {
    console.log(`GONE    ${rule}  (${file} no longer has the line this break changes)`)
    continue
  }
  writeFileSync(file, broken)
  const run = spawnSync('npx', ['--no-install', 'vitest', 'run', ...all], { encoding: 'utf8' })
  writeFileSync(file, original)
  const failures = [...`${run.stdout}${run.stderr}`.matchAll(/^\s*(?:×|FAIL)\s+(.*)$/gm)].map(([, line]) => line.trim())
  const caught = run.status !== 0 && failures.length > 0
  if (caught) caughtCount += 1
  console.log(`${caught ? 'CAUGHT' : 'MISSED'}  ${rule}  (${file})`)
  for (const line of [...new Set(failures)].slice(0, 2)) console.log(`          ${line.slice(0, 150)}`)
}
console.log(`\n${caughtCount} of ${breaks.length} breaks caught, at ${execFileSync('git', ['rev-parse', '--short', 'HEAD']).toString().trim()}`)
console.log(execFileSync('git', ['status', '--short']).toString() || 'working tree clean after the run')
