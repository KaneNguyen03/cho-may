import { expect, test } from 'vitest'
import { check, relativeLinks } from './doc-links.mjs'

const files = new Set(['docs/design.md', 'docs/qa/pr-1/phone.png', 'design/looks/CREDITS.md', 'LICENSE'])
const exists = (path) => files.has(path)

test.each([
  ['[design](design.md)', ['design.md']],
  ['[section](design.md#8-design-system)', ['design.md#8-design-system']],
  ['![phone](qa/pr-1/phone.png "The page")', ['qa/pr-1/phone.png']],
  ['[credits]: ../design/looks/CREDITS.md', ['../design/looks/CREDITS.md']],
  ['<img src="qa/pr-1/phone.png" alt="">', ['qa/pr-1/phone.png']],
  ['[Next.js](https://nextjs.org/docs) and [mail](mailto:a@example.com)', []],
  ['[above](#the-list)', []],
  ['Run `[x](missing.md)` to see', []],
  ['```md\n[x](missing.md)\n```', []],
])('reads the relative links of %j', (markdown, links) => {
  expect(relativeLinks(markdown)).toEqual(links)
})

test('passes links that resolve from the document', () => {
  const markdown = '[a](design.md) [b](qa/pr-1/phone.png) [c](../design/looks/CREDITS.md) [d](/LICENSE)'
  expect(check('docs/README.md', markdown, exists)).toEqual([])
})

test('passes a link with a section after the file', () => {
  expect(check('docs/README.md', '[a](design.md#7-security)', exists)).toEqual([])
})

test('refuses a link to a file that is not there', () => {
  expect(check('docs/README.md', '[a](desing.md)', exists)).toEqual([
    'docs/README.md: the link to desing.md does not resolve',
  ])
})

test('resolves from the folder of the document, not from the repository', () => {
  expect(check('docs/qa/pr-1/README.md', '[a](design.md)', exists)).toHaveLength(1)
  expect(check('docs/qa/pr-1/README.md', '[a](../../design.md)', exists)).toEqual([])
})
