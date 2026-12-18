import { expect, test } from 'vitest'
import { check } from './no-comments.mjs'

const slashes = '//'
const open = '/*'
const close = '*/'
const environment = ['@vitest', 'environment jsdom'].join('-')

test.each([
  ['a.ts', `const address = 'https://example.com/a${slashes}b'`],
  ['a.ts', `const pattern = /a\\/\\/b/g\nconst half = 4 / 2 / 1`],
  ['a.ts', `const text = \`\${1} ${slashes} still text ${open} too ${close}\``],
  ['a.tsx', `export const A = () => <p>see http:${slashes}example.com ${slashes} text</p>`],
  ['a.mjs', `#!/usr/bin/env node\nconsole.log('#${slashes}')`],
  ['a.css', `a::after { content: '${open} text ${close}'; }`],
  ['a.sh', `#!/usr/bin/env bash\necho "$#" "\${#name}" 'a # b' x#y`],
  ['a.sh', `cat <<'END'\n# a heading in a document\nEND\necho done`],
  ['a.yml', `name: ci\nrun: echo "#1" && echo '# two'`],
])('finds no comment in %s: %j', (file, text) => {
  expect(check(text, file)).toEqual([])
})

test.each([
  ['a.ts', `const a = 1 ${slashes} the first`, 1],
  ['a.ts', `const a = 1\n${open} a block ${close}\nconst b = 2`, 2],
  ['a.tsx', `export const A = () => <p>{${open} hidden ${close}}</p>`, 1],
  ['a.tsx', `export const A = () => (\n  ${slashes} why\n  <p />\n)`, 2],
  ['a.mjs', `${slashes} @ts-expect-error\nconst a = 1`, 1],
  ['a.mjs', `${slashes} eslint-disable-next-line no-console\nconsole.log(1)`, 1],
  ['a.css', `a { color: red; } ${open} brand ${close}`, 1],
  ['a.sh', `#!/usr/bin/env bash\nset -e\n# wait here\nsleep 1`, 3],
  ['a.yml', `name: ci\non: push # every push`, 2],
  ['a.sh', `wc -l <<< "$out"\ngrep -c x <<<word\n# after a here-string\nword`, 3],
  ['a.toml', `title = "x"\n# note`, 2],
])('refuses the comment in %s: %j', (file, text, line) => {
  const problems = check(text, file)
  expect(problems).toHaveLength(1)
  expect(problems[0]).toContain(`${file}:${line}: a comment that is not one of the allowed kinds`)
})

test.each([
  ['a licence header', 'a.ts', `${slashes} SPDX-License-Identifier: MIT\nexport const a = 1`],
  ['a licence header after the shebang', 'a.sh', `#!/bin/sh\n# Copyright 2026 the authors\necho a`],
  [
    'a platform constraint with its link',
    'a.ts',
    `${slashes} Next.js reads this export by name:\n${slashes} https://nextjs.org/docs/app/api-reference/file-conventions/proxy\nexport const config = {}`,
  ],
  ['an issue link', 'a.css', `${open} https://github.com/tailwindlabs/tailwindcss/issues/1 ${close}\na { color: red; }`],
  [
    'a lint suppression with its reason',
    'a.ts',
    `${slashes} eslint-disable-next-line no-console -- the script reports to the terminal\nconsole.log(1)`,
  ],
  ['a type suppression with its reason', 'a.ts', `${slashes} @ts-expect-error the types lag the runtime\nconst a: number = 'a'`],
  ['a doc comment on a public API', 'a.ts', `${open}* Adds two prices in đồng. ${close}\nexport function add() {}`],
  ['a test environment directive', 'a.test.tsx', `${slashes} ${environment}\nexport {}`],
  ['a link in a workflow', 'a.yml', `name: ci\n# https://docs.github.com/actions limits this to 6 hours\non: push`],
])('allows %s', (_, file, text) => {
  expect(check(text, file)).toEqual([])
})

test('refuses a licence that is not at the top of the file', () => {
  expect(check(`const a = 1\n${slashes} licence: MIT`, 'a.ts')).toHaveLength(1)
})

test('refuses a doc comment on something that is not exported', () => {
  expect(check(`${open}* Adds. ${close}\nconst add = () => 1`, 'a.ts')).toHaveLength(1)
})

test('reports two separate comments separately', () => {
  expect(check(`${slashes} one\nconst a = 1\n\n${slashes} two\nconst b = 2`, 'a.ts')).toHaveLength(2)
})
