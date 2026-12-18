import { finish, isMain, read, trackedFiles } from './lib.mjs'

const names =
  'Shopee, Lazada, Tiki, Sendo, Chotot, TikTok Shop, Amazon, eBay, Alibaba, AliExpress, Taobao, Tmall, Temu, Shein, Etsy, Rakuten, Mercado Libre, Tokopedia, Bukalapak, Flipkart, Zalora, Zalando, Coupang, Pinduoduo, Walmart, Jumia'.split(
    ', ',
  )
const namesInThisCaseOnly = ['Chợ Tốt', 'Cho Tot']

const colours = {
  Shopee: ['#ee4d2d', '#f53d2d', '#ff6633'],
  Lazada: ['#0f146d', '#f57224', '#1e71ff'],
  Tiki: ['#1a94ff'],
  'TikTok Shop': ['#fe2c55', '#25f4ee'],
  Amazon: ['#ff9900', '#232f3e'],
  eBay: ['#e53238', '#0064d2', '#f5af02', '#86b817'],
  Alibaba: ['#ff6a00'],
  Taobao: ['#ff5000'],
  Temu: ['#fb7701'],
  Etsy: ['#f1641e'],
  'Mercado Libre': ['#ffe600'],
}
const colourOwner = Object.fromEntries(
  Object.entries(colours).flatMap(([owner, values]) => values.map((value) => [value, owner])),
)

const scanned = /\.(ts|tsx|mts|cts|js|jsx|mjs|cjs|css|json|html|svg|sql|sh|yml|yaml|toml|txt)$/
const skipped = /^(docs\/|design\/|package-lock\.json$|scripts\/guards\/brand\.)/

function wholeWords(list, flags) {
  const words = list.map((name) => name.replace(/ /g, '[\\s_-]*')).join('|')
  return new RegExp(`(?<![\\p{L}\\p{N}])(${words})(?![\\p{L}\\p{N}])`, flags)
}

const namePatterns = [wholeWords(names, 'giu'), wholeWords(namesInThisCaseOnly, 'gu')]
const colourPattern = /#(?:[0-9a-f]{8}|[0-9a-f]{6}|[0-9a-f]{3,4})(?![0-9a-f])|rgba?\([^)]*\)/gi

function sixDigits(colour) {
  const digits = colour.slice(1).toLowerCase()
  if (colour.startsWith('#')) return `#${digits.length < 6 ? digits.slice(0, 3).replace(/./g, '$&$&') : digits.slice(0, 6)}`
  const parts = (colour.match(/[\d.]+/g) ?? []).slice(0, 3)
  return `#${parts.map((part) => Math.round(Number(part)).toString(16).padStart(2, '0')).join('')}`
}

export function check(text) {
  const problems = []
  text
    .normalize('NFC')
    .split('\n')
    .forEach((line, index) => {
      for (const pattern of namePatterns)
        for (const [found] of line.matchAll(pattern))
          problems.push(`line ${index + 1}: "${found}" is the name of a real marketplace`)
      for (const [found] of line.matchAll(colourPattern))
        if (colourOwner[sixDigits(found)])
          problems.push(`line ${index + 1}: ${found} is a brand colour of ${colourOwner[sixDigits(found)]}`)
    })
  return problems
}

if (isMain(import.meta)) {
  const files = trackedFiles().filter((file) => scanned.test(file) && !skipped.test(file))
  finish(
    'brand',
    files.flatMap((file) => check(read(file)).map((problem) => `${file}, ${problem}`)),
  )
}
