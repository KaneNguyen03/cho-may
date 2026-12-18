import { finish, read, trackedFiles } from './lib.mjs'

const names = [
  'Shopee',
  'Lazada',
  'Tiki',
  'Sendo',
  'Chotot',
  'TikTok Shop',
  'Amazon',
  'eBay',
  'Alibaba',
  'AliExpress',
  'Taobao',
  'Tmall',
  'Temu',
  'Shein',
  'Etsy',
  'Rakuten',
  'Mercado Libre',
  'Tokopedia',
  'Bukalapak',
  'Flipkart',
  'Zalora',
  'Zalando',
  'Coupang',
  'Pinduoduo',
  'Walmart',
  'Jumia',
]
const namesInThisCaseOnly = ['Chợ Tốt', 'Cho Tot']

const colours = {
  '#ee4d2d': 'Shopee',
  '#f53d2d': 'Shopee',
  '#0f146d': 'Lazada',
  '#f57224': 'Lazada',
  '#1a94ff': 'Tiki',
  '#ff9900': 'Amazon',
  '#232f3e': 'Amazon',
  '#e53238': 'eBay',
  '#0064d2': 'eBay',
  '#f5af02': 'eBay',
  '#86b817': 'eBay',
  '#ff6a00': 'Alibaba',
  '#ff5000': 'Taobao',
  '#fb7701': 'Temu',
  '#f1641e': 'Etsy',
  '#ffe600': 'Mercado Libre',
}

const scanned = /\.(ts|tsx|mts|cts|js|jsx|mjs|cjs|css|json|html|svg|sql|sh|yml|yaml|toml|txt)$/
const skipped = /^(docs\/|design\/|package-lock\.json$|scripts\/guards\/brand\.)/

function wholeWords(list, flags) {
  const words = list.map((name) => name.replace(/ /g, '[\\s_-]*')).join('|')
  return new RegExp(`(?<![\\p{L}\\p{N}])(${words})(?![\\p{L}\\p{N}])`, flags)
}

const namePatterns = [wholeWords(names, 'giu'), wholeWords(namesInThisCaseOnly, 'gu')]
const colourPattern = new RegExp(Object.keys(colours).join('|'), 'gi')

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
        problems.push(`line ${index + 1}: ${found} is a brand colour of ${colours[found.toLowerCase()]}`)
    })
  return problems
}

if (import.meta.main) {
  const files = trackedFiles().filter((file) => scanned.test(file) && !skipped.test(file))
  finish(
    'brand',
    files.flatMap((file) => check(read(file)).map((problem) => `${file}, ${problem}`)),
  )
}
