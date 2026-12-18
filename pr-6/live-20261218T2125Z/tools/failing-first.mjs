import { execFileSync, spawnSync } from 'node:child_process'
import { readFileSync, writeFileSync } from 'node:fs'

const css = 'src/app/globals.css'
const all = ['src/app', 'src/ui']

const breaks = [
  ['contrast: brick lightened', css, '--color-brick: #9b2c1f;', '--color-brick: #c96a5e;'],
  ['contrast: ochre ring darkened towards pine', css, '--color-ochre: #e2b13c;', '--color-ochre: #3f6b52;'],
  ['type token: 17 px becomes 18 px', css, '--text-lg: 1.0625rem;', '--text-lg: 1.125rem;'],
  ['shape token: a third corner radius', css, '--radius-md: 0.375rem;', '--radius-md: 0.375rem;\n  --radius-lg: 0.75rem;'],
  ['tap target utility shrunk to 40 px', css, 'min-height: 2.75rem;', 'min-height: 2.5rem;'],
  ['focus ring thinned to 2 px', css, 'outline: 3px solid var(--color-pine);', 'outline: 2px solid var(--color-pine);'],
  ['review 1: the ochre ring rule on pine deleted', css, /\n  \.bg-pine :focus-visible \{\n    outline-color: var\(--color-ochre\);\n  \}\n/, '\n'],
  ['review 1: the ochre ring rule turned pine', css, 'outline-color: var(--color-ochre);', 'outline-color: var(--color-pine);'],
  ['review 1: the ochre ring taken off the search button', 'src/ui/Header.tsx', ' focus-visible:outline-ochre', ''],
  ['review 1: a pine ring written on the deal card', 'src/ui/DealCard.tsx', 'className="tap relative block', 'className="tap outline-pine relative block'],
  ['review 2: the stepper ignores a given value', 'src/ui/QuantityStepper.tsx', 'value ?? chosen', 'chosen'],
  ['review 2: the stepper no longer kept inside its bounds', 'src/ui/QuantityStepper.tsx', 'Math.min(Math.max(value ?? chosen, min), max)', '(value ?? chosen)'],
  ['review 3: the quantity is no longer spoken', 'src/ui/QuantityStepper.tsx', /output/g, 'span'],
  ['review 3: a stepper button is disabled under the user', 'src/ui/QuantityStepper.tsx', 'aria-disabled={locked || undefined}', 'disabled={locked}'],
  ['review 3: a stepper button at its bound still takes the press', 'src/ui/QuantityStepper.tsx', 'onClick={locked ? undefined : press}', 'onClick={press}'],
  ['review 3: a disabled stepper still sends its quantity', 'src/ui/QuantityStepper.tsx', 'value={quantity} disabled={disabled} />', 'value={quantity} />'],
  ['review 3: a pending button is disabled under the user', 'src/ui/Button.tsx', 'aria-disabled={pending || undefined}', 'disabled={pending}'],
  ['review 3: a pending button still takes the press', 'src/ui/Button.tsx', 'onClick={pending ? (event) => event.preventDefault() : onClick}', 'onClick={onClick}'],
  ['review 4: the header drops what is put in its slot', 'src/ui/Header.tsx', '          {children}\n', ''],
  ['review 5: prices fixed to Vietnamese again', 'src/ui/Price.tsx', 'amount.toLocaleString(locale,', "amount.toLocaleString('vi-VN',"],
  ['review 5: the deal card ignores the language', 'src/ui/DealCard.tsx', '<Price locale={locale}', '<Price locale="en"'],
  ['review 5: the deal card always writes Vietnamese', 'src/ui/DealCard.tsx', '<Price locale={locale}', '<Price locale="vi"'],
  ['review 6: the sized files are dropped', 'src/ui/Photo.tsx', 'srcSet={srcSet}', 'srcSet={undefined}'],
  ['review 6: the product card no longer says how wide it is shown', 'src/ui/ProductCard.tsx', /\n        sizes="[^"]+"/, ''],
  ['review 6: photos load at once', 'src/ui/Photo.tsx', 'loading="lazy"', 'loading="eager"'],
  ['review 9: motion-safe taken off the button', 'src/ui/Button.tsx', 'motion-safe:transition-colors', 'transition-colors'],
  ['review 9: motion-safe taken off the stepper', 'src/ui/QuantityStepper.tsx', 'motion-safe:transition-colors', 'transition-colors'],
  ['review 9: motion-safe taken off the tabs', 'src/ui/Tabs.tsx', 'motion-safe:transition-colors', 'transition-colors'],
  ['review 9: motion-safe taken off the category chip', 'src/ui/CategoryChip.tsx', 'motion-safe:transition-colors', 'transition-colors'],
  ['review 9: a 19 px name written by hand', 'src/ui/ProductCard.tsx', 'text-lg/name', 'text-[19px]/name'],
  ['review 9: a 3 px corner written by hand', 'src/ui/DealCard.tsx', 'w-full rounded-sm object-cover', 'w-full rounded-[3px] object-cover'],
  ['review 9: a colour written by hand', 'src/ui/Badge.tsx', "ochre: 'bg-ochre text-ink'", "ochre: 'bg-[#ffcc00] text-ink'"],
  ['field: an error no longer marks the input invalid', 'src/ui/Field.tsx', "'aria-invalid': error ? true : undefined,", "'aria-invalid': undefined,"],
  ['field: the hint goes when there is an error', 'src/ui/Field.tsx', '      {hint && (', '      {hint && !error && ('],
  ['price: no longer written in đồng', 'src/ui/Price.tsx', "{ style: 'currency', currency: 'VND' }", '{}'],
  ['deal card: percentage rounded down', 'src/ui/DealCard.tsx', 'Math.round((1 - vnd / was.vnd) * 100)', 'Math.floor((1 - vnd / was.vnd) * 100)'],
  ['header: cart badge shown at zero', 'src/ui/Header.tsx', '{cartCount > 0 && (', '{cartCount >= 0 && ('],
  ['pagination: links back from page 1', 'src/ui/Pagination.tsx', 'to >= 1 && to <= pages', 'to >= 0 && to <= pages'],
  ['tabs: current tab no longer marked', 'src/ui/Tabs.tsx', "aria-current={tab.current ? 'page' : undefined}", 'aria-current={undefined}'],
  ['alert: an error is no longer announced', 'src/ui/Alert.tsx', "role: 'alert'", "role: 'status'"],
  ['stars: filled by rounding up', 'src/ui/Stars.tsx', 'Math.round(value)', 'Math.ceil(value)'],
  ['stars: an empty star is filled like a full one', 'src/ui/Stars.tsx', "fill={on ? 'currentColor' : 'none'}", 'fill="currentColor"'],
  ['tap target: taken off the tabs', 'src/ui/Tabs.tsx', 'className="tap inline-flex', 'className="inline-flex'],
  ['tap target: taken off the checkbox label', 'src/ui/Choice.tsx', 'className="tap inline-flex', 'className="inline-flex'],
  ['focus ring: hidden on every button', 'src/ui/Button.tsx', "'tap inline-flex", "'tap outline-none inline-flex"],
  ['a photo without alt text', 'src/ui/Photo.tsx', 'alt={alt}', ''],
]

let missed = 0
for (const [rule, file, from, to] of breaks) {
  const original = readFileSync(file, 'utf8')
  const broken = original.replace(from, to)
  if (broken === original) throw new Error(`${file} does not contain: ${from}`)
  writeFileSync(file, broken)
  const run = spawnSync('npx', ['--no-install', 'vitest', 'run', ...all], { encoding: 'utf8' })
  writeFileSync(file, original)
  const failures = [...`${run.stdout}${run.stderr}`.matchAll(/^\s*×\s+(.*)$/gm)].map(([, line]) => line.trim().replace(/ \d+ms$/, ''))
  const caught = run.status !== 0 && failures.length > 0
  if (!caught) missed += 1
  console.log(`${caught ? 'CAUGHT' : 'MISSED'}  ${rule}  (${file})`)
  for (const line of [...new Set(failures)].slice(0, 2)) console.log(`          ${line.slice(0, 150)}`)
}
console.log(`\n${breaks.length - missed} of ${breaks.length} breaks caught, at ${execFileSync('git', ['rev-parse', '--short', 'HEAD']).toString().trim()}`)
console.log(execFileSync('git', ['status', '--short']).toString() || 'working tree clean after the run')
process.exitCode = missed ? 1 : 0
