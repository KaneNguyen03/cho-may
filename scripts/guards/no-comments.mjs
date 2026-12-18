import ts from 'typescript'
import { finish, isMain, read, trackedFiles } from './lib.mjs'

const script = /\.(ts|tsx|mts|cts|js|jsx|mjs|cjs)$/
const stylesheet = /\.css$/
const hashed = /\.(sh|bash|yml|yaml|toml)$/
const skipped = /^design\//

const licence = /SPDX-License-Identifier|copyright|licen[cs]e/i
const link = /https?:\/\/\S+/
const suppression =
  /^(eslint-enable\b|(eslint|stylelint)-disable\S*\s.*\s--\s+\S|@ts-(expect-error|ignore)\s+\S|(v8|c8|istanbul) ignore\b.*\s--\s+\S)/
const directive = /^(@vitest-environment\s|@jsxImportSource\s|@ts-check\b|<reference\s)/

function scriptComments(text, file) {
  const source = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true)
  const found = new Map()
  const jsxText = []
  const visit = (node) => {
    if (node.kind === ts.SyntaxKind.JsxText) {
      jsxText.push(node)
      return
    }
    for (const range of ts.getLeadingCommentRanges(text, node.pos) ?? []) found.set(range.pos, range.end)
    for (const range of ts.getTrailingCommentRanges(text, node.end) ?? []) found.set(range.pos, range.end)
    node.getChildren(source).forEach(visit)
  }
  visit(source)
  return [...found]
    .filter(([start]) => !jsxText.some((node) => start >= node.pos && start < node.end))
    .map(([start, end]) => ({ start, end }))
}

function stylesheetComments(text) {
  const tokens = text.matchAll(/"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|\/\*[\s\S]*?\*\//g)
  return [...tokens]
    .filter((token) => token[0].startsWith('/*'))
    .map((token) => ({ start: token.index, end: token.index + token[0].length }))
}

function hashIndex(line) {
  let quote = null
  for (let index = 0; index < line.length; index++) {
    const character = line[index]
    if (quote) {
      if (character === '\\' && quote === '"') index++
      else if (character === quote) quote = null
    } else if (character === '"' || character === "'") quote = character
    else if (character === '\\') index++
    else if (character === '#' && (index === 0 || /\s/.test(line[index - 1]))) return index
  }
  return -1
}

function hashComments(text) {
  const found = []
  let offset = 0
  let heredocEnd = null
  for (const line of text.split('\n')) {
    if (heredocEnd !== null) {
      if (line.trim() === heredocEnd) heredocEnd = null
    } else {
      const index = offset === 0 && line.startsWith('#!') ? -1 : hashIndex(line)
      if (index >= 0) found.push({ start: offset + index, end: offset + line.length })
      const code = index >= 0 ? line.slice(0, index) : line
      heredocEnd = /(?<!<)<<(?!<)-?\s*["']?([A-Za-z_]\w*)["']?/.exec(code)?.[1] ?? null
    }
    offset += line.length + 1
  }
  return found
}

function blocks(text, comments) {
  const merged = []
  for (const comment of comments.sort((a, b) => a.start - b.start)) {
    const last = merged.at(-1)
    const gap = last ? text.slice(last.end, comment.start) : 'x'
    if (/^[ \t]*\n?[ \t]*$/.test(gap)) last.end = comment.end
    else merged.push({ ...comment })
  }
  return merged
}

function allowed(text, block, header) {
  const raw = text.slice(block.start, block.end)
  const body = raw
    .replace(/^(\/\*+|\/\/+|#+)\s*/, '')
    .replace(/\*+\/$/, '')
    .trim()
  if (header && licence.test(body)) return true
  if (link.test(body) || suppression.test(body) || directive.test(body)) return true
  return raw.startsWith('/**') && /^\s*export\b/.test(text.slice(block.end))
}

export function check(text, file) {
  const comments = script.test(file)
    ? scriptComments(text, file)
    : stylesheet.test(file)
      ? stylesheetComments(text)
      : hashComments(text)
  const problems = []
  let headerEnd = text.startsWith('#!') ? text.indexOf('\n') + 1 : 0
  for (const block of blocks(text, comments)) {
    const header = headerEnd !== null && text.slice(headerEnd, block.start).trim() === ''
    headerEnd = header ? block.end : null
    if (allowed(text, block, header)) continue
    const line = text.slice(0, block.start).split('\n').length
    const start = text.slice(block.start, block.end).split('\n')[0].slice(0, 60)
    problems.push(`${file}:${line}: a comment that is not one of the allowed kinds: ${start}`)
  }
  return problems
}

if (isMain(import.meta)) {
  const files = trackedFiles().filter(
    (file) => (script.test(file) || stylesheet.test(file) || hashed.test(file)) && !skipped.test(file),
  )
  finish(
    'no-comments',
    files.flatMap((file) => check(read(file), file)),
  )
}
