import { finish, read, trackedFiles } from './lib.mjs'

const names =
  'Shopee, Lazada, Tiki, Sendo, Chotot, TikTok Shop, Amazon, eBay, Alibaba, AliExpress, Taobao, Tmall, Temu, Shein, Etsy, Rakuten, Mercado Libre, Tokopedia, Bukalapak, Flipkart, Zalora, Zalando, Coupang, Pinduoduo, Walmart, Jumia'.split(
    ', ',
  )
const namesInThisCaseOnly = ['Chợ Tốt', 'Cho Tot']

const colours = {
  Shopee: ['#ee4d2d', '#f53d2d'],
  Lazada: ['#0f146d', '#f57224'],
  Tiki: ['#1a94ff'],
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
const colourPattern = new RegExp(Object.keys(colourOwner).join('|'), 'gi')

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
        problems.push(`line ${index + 1}: ${found} is a brand colour of ${colourOwner[found.toLowerCase()]}`)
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
