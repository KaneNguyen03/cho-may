import { ESLint } from 'eslint'
import { expect, test } from 'vitest'

const lint = new ESLint()
const refusals = async (code: string, file: string) =>
  (await lint.lintText(code, { filePath: file })).flatMap((result) => result.messages).filter((message) => message.ruleId === 'no-restricted-syntax' && message.message.includes('drawn as text'))

test.each([
  ['a component that hands React a string as HTML', 'src/features/product/Shown.tsx', 'export const Shown = ({ words }: { words: string }) => <p dangerouslySetInnerHTML={{ __html: words }} />\n'],
  ['the same through createElement', 'src/ui/Shown.ts', "import { createElement } from 'react'\nexport const shown = (words: string) => createElement('p', { dangerouslySetInnerHTML: { __html: words } })\n"],
  ['a script that writes HTML into an element', 'src/ui/Shown.ts', 'export const show = (box: HTMLElement, words: string) => {\n  box.innerHTML = words\n}\n'],
  ['a script that adds HTML beside an element', 'src/features/cart/Shown.ts', "export const show = (box: HTMLElement, words: string) => box.insertAdjacentHTML('beforeend', words)\n"],
  ['the data layer', 'src/server/data/shown.ts', 'export const show = (box: HTMLElement, words: string) => {\n  box.outerHTML = words\n}\n'],
  ['the pure rules', 'src/domain/shown.ts', 'export const show = (box: { innerHTML: string }, words: string) => {\n  box.innerHTML = words\n}\n'],
  ['a test file', 'src/ui/Shown.test.tsx', 'export const Shown = ({ words }: { words: string }) => <p dangerouslySetInnerHTML={{ __html: words }} />\n'],
])('lint refuses HTML set from a string in %s', { timeout: 120_000 }, async (_, file, code) => {
  expect(await refusals(code, file)).toHaveLength(1)
})

test('lint takes the same words drawn as text, and a read of what was drawn', { timeout: 120_000 }, async () => {
  expect(await refusals('export const Shown = ({ words }: { words: string }) => <p>{words}</p>\n', 'src/ui/Shown.tsx')).toEqual([])
  expect(await refusals('export const drawn = (box: HTMLElement) => box.innerHTML\n', 'src/ui/Shown.test.ts')).toEqual([])
})
