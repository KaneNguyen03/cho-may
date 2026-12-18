import { readFileSync } from 'node:fs'
import { expect, test } from 'vitest'
import { check } from './brand.mjs'

test.each([
  'Chợ Mây: chợ trực tuyến của những gian hàng nhỏ khắp ba miền.',
  '--color-ochre: #e2b13c;',
  'https://s3.amazonaws.com/bucket/photo.jpg',
  'const shopeeper = 1',
  'Một phiên chợ tốt, giá tốt',
  'color: #fff; background: rgb(248, 242, 230); border: 1px solid #d9cbb3cc',
])('passes "%s"', (line) => {
  expect(check(line)).toEqual([])
})

test.each([
  ['Mua sắm như trên Shopee', 'Shopee'],
  ['href="https://tiki.vn"', 'tiki'],
  ['const source = "chotot.com"', 'chotot'],
  ['mercado-libre', 'mercado-libre'],
  ['Rẻ hơn Chợ Tốt', 'Chợ Tốt'],
  ['<title>LAZADA</title>', 'LAZADA'],
])('refuses the name in "%s"', (line, found) => {
  expect(check(line)).toEqual([`line 1: "${found}" is the name of a real marketplace`])
})

test.each([
  ['--color-accent: #EE4D2D;', '#EE4D2D', 'Shopee'],
  ['fill="#1a94ff"', '#1a94ff', 'Tiki'],
  ['color: #ee4d2d80;', '#ee4d2d80', 'Shopee'],
  ['color: #F63;', '#F63', 'Shopee'],
  ['background: rgb(238, 77, 45);', 'rgb(238, 77, 45)', 'Shopee'],
  ['fill: rgba(254 44 85 / 50%)', 'rgba(254 44 85 / 50%)', 'TikTok Shop'],
  ['border-color: #1E71FF', '#1E71FF', 'Lazada'],
])('refuses the colour in "%s"', (line, found, owner) => {
  expect(check(line)).toEqual([`line 1: ${found} is a brand colour of ${owner}`])
})

test('reports the line of each find', () => {
  expect(check('a\nb\nShopee and Temu')).toEqual([
    'line 3: "Shopee" is the name of a real marketplace',
    'line 3: "Temu" is the name of a real marketplace',
  ])
})

test('the look A tokens carry no brand colour', () => {
  expect(check(readFileSync(new URL('../../src/app/globals.css', import.meta.url), 'utf8'))).toEqual([])
})
