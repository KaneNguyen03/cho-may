import { existsSync } from 'node:fs'
import { dirname, join, normalize } from 'node:path'
import { finish, isMain, read, root, trackedFiles } from './lib.mjs'

const outside = /^([a-z][a-z0-9+.-]*:|#)/i

export function relativeLinks(markdown) {
  const prose = markdown.replace(/^(```|~~~)[\s\S]*?^\1.*$/gm, '').replace(/`[^`\n]*`/g, '')
  const inline = [...prose.matchAll(/\]\(\s*<?([^)\s>]+)>?(?:\s+"[^"]*")?\s*\)/g)]
  const reference = [...prose.matchAll(/^\s*\[[^\]]+\]:\s*<?(\S+?)>?(?:\s|$)/gm)]
  const html = [...prose.matchAll(/\b(?:src|href)="([^"]+)"/g)]
  return [...inline, ...reference, ...html].map((match) => match[1]).filter((link) => !outside.test(link))
}

export function check(file, markdown, exists) {
  return relativeLinks(markdown)
    .filter((link) => {
      const path = decodeURIComponent(link.split(/[?#]/)[0])
      return !exists(path.startsWith('/') ? normalize(path.slice(1)) : join(dirname(file), path))
    })
    .map((link) => `${file}: the link to ${link} does not resolve`)
}

if (isMain(import.meta)) {
  const documents = trackedFiles().filter((file) => /^(docs\/.*|[^/]+)\.md$/.test(file))
  const exists = (path) => !path.startsWith('..') && existsSync(join(root, path))
  finish(
    'doc-links',
    documents.flatMap((file) => check(file, read(file), exists)),
  )
}
