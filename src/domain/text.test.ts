import { expect, test } from 'vitest'
import { closeEnough, fold, tidyText, wordSimilarity } from './text'

const shapes = { a: 'aăâ', e: 'eê', i: 'i', o: 'oôơ', u: 'uư', y: 'y' }
const tones = ['', '\u0300', '\u0301', '\u0309', '\u0303', '\u0323']
const vowels = Object.entries(shapes).flatMap(([plain, written]) =>
  [...written].flatMap((shape) => tones.map((tone) => ({ plain, letter: `${shape}${tone}`.normalize('NFC') }))),
)

test('every Vietnamese vowel folds to its plain letter under every tone, in either case, composed or not', () => {
  const letters = vowels.map(({ letter }) => letter)
  expect(new Set(letters).size).toBe(12 * 6)
  expect(letters).toEqual(expect.arrayContaining(['ằ', 'ẩ', 'ễ', 'ị', 'ợ', 'ữ', 'ỷ']))
  for (const { plain, letter } of vowels)
    for (const written of [letter, letter.toUpperCase(), letter.normalize('NFD'), letter.toUpperCase().normalize('NFD')])
      expect(fold(written), written).toBe(plain)
})

test('đ folds to d, in either case', () => {
  expect(fold('đ')).toBe('d')
  expect(fold('Đ')).toBe('d')
  expect(fold('Đèn lồng lụa Hội An')).toBe('den long lua hoi an')
})

test.each([
  ['Cà phê Robusta rang mộc 500 g', 'ca phe robusta rang moc 500 g'],
  ["Fresh bird's-eye chillies, 300 g", 'fresh bird s eye chillies 300 g'],
  ['  Nón\tlá \n cọ  ', 'non la co'],
  ['Bút chì gỗ 2B, hộp 12 cây', 'but chi go 2b hop 12 cay'],
  ['İstanbul', 'istanbul'],
  ['<script>alert(1)</script>', 'script alert 1 script'],
  ["'; drop table products; --", 'drop table products'],
  ['汉字 ☕ …', ''],
  ['', ''],
])('%j folds to %j', (written, folded) => {
  expect(fold(written)).toBe(folded)
})

test('whatever comes in, only plain letters, digits and single spaces come out', () => {
  const hostile = ['\u0000\u202e%00', 'a\u00a0b', 'ß ø ł æ', '𝓬𝓪 𝓹𝓱𝓮', '%_\\', 'x'.repeat(5000), String.fromCodePoint(0xd83d), 'ＣＡ　ＰＨＥ']
  for (const written of hostile) expect(fold(written), written).toMatch(/^([a-z0-9]+( [a-z0-9]+)*)?$/)
})

test('two texts are as alike as pg_trgm says in its own manual', () => {
  expect(wordSimilarity('word', 'two words')).toBe(4 / 7)
  expect(wordSimilarity('apple', 'green apples')).toBe(5 / 8)
})

test('a query typed without diacritics meets its title in full, and "ca fe" still meets "cà phê"', () => {
  const coffee = fold('Cà phê Robusta rang mộc 500 g')
  expect(wordSimilarity(fold('ca phe'), coffee)).toBe(1)
  expect(wordSimilarity(fold('CÀ PHÊ'), coffee)).toBe(1)
  expect(wordSimilarity(fold('ca fe'), coffee)).toBe(closeEnough)
  expect(wordSimilarity(fold('ca phe'), fold('Phin cà phê inox kèm ly thủy tinh'))).toBe(1)
  expect(wordSimilarity('ca phe', 'Cà phê')).toBeLessThan(closeEnough)
})

test('a word that starts like the query is close enough only when it is one letter longer', () => {
  expect(wordSimilarity('bag', 'patterned rattan back basket')).toBeLessThan(closeEnough)
  expect(wordSimilarity('tra', 'waxed cowhide travel bag')).toBeLessThan(closeEnough)
  expect(wordSimilarity('tra', 'bo co trang diem')).toBe(3 / 7)
  expect(wordSimilarity('tra', 'trau ba trong gio may')).toBe(closeEnough)
  expect(wordSimilarity('tra', 'hong tra bao loc 200 g')).toBe(1)
})

test('half of a query that matches whole is close enough when the other half is no longer than it', () => {
  expect(wordSimilarity('ca zz', 'ca phe')).toBe(closeEnough)
  expect(wordSimilarity('ca fee', 'ca phe')).toBe(3 / 7)
  expect(wordSimilarity('nom', 'non la')).toBe(1 / 3)
})

test('nothing is like an empty text, and an empty query is like nothing', () => {
  expect(wordSimilarity('', 'ca phe')).toBe(0)
  expect(wordSimilarity('ca phe', '')).toBe(0)
  expect(wordSimilarity('', '')).toBe(0)
})

test.each([
  ['  Giỏ\tmây \n đan  tay ', 'Giỏ mây đan tay'],
  ['Gio\u0309 ma\u0302y', 'Giỏ mây'],
  ['a\u200bb\u200dc\ufeffd', 'a b c d'],
  ['\u202egnort\u202c \u2066x\u2069 \u200fy', 'gnort x y'],
  ['x\u0000y\u001bz', 'x y z'],
  ['e\u0301\u0301\u0301\u0301\u0301\u0301', 'é\u0301\u0301\u0301'],
  ['Nón lá 🎋 đẹp', 'Nón lá 🎋 đẹp'],
  ['<b>đậm</b> & "nháy"', '<b>đậm</b> & "nháy"'],
  ['\u200b \u00a0\u2028', ''],
])('tidyText(%j) is %j', (typed, kept) => {
  expect(tidyText(typed)).toBe(kept)
})

test('tidied text folds to what the typed text folds to, and tidying twice changes nothing', () => {
  for (const typed of ['  Cà\u200b phê\u0301  ', 'A\u202eB', 'Tra\u0300 sen \n Tây Hồ']) {
    expect(fold(tidyText(typed))).toBe(fold(typed.replace(/\p{C}/gu, ' ')))
    expect(tidyText(tidyText(typed))).toBe(tidyText(typed))
  }
})

test('letters that show as nothing are spaces: a line made of them alone is empty, and between words they are one space', () => {
  const blank = ['\u3164', '\u115f', '\u1160', '\uffa0', '\u2800']
  for (const each of blank) expect(tidyText(each.repeat(3)), each.codePointAt(0)?.toString(16)).toBe('')
  expect(tidyText(`Giỏ${blank.join('')}cói \u3164`)).toBe('Giỏ cói')
})
