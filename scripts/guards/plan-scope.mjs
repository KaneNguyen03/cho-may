import {
  changedFiles,
  finish,
  isMain,
  planEntry,
  pullRequest,
  readPlan,
  skip,
  trackedFiles,
} from './lib.mjs'

const testFile = /\.(test|spec)\.[^./]+$/

export function globToRegExp(glob) {
  const source = glob
    .replace(/[.+?^$()|[\]\\]/g, '\\$&')
    .replace(/\{([^}]*)\}/g, (_, list) => `(?:${list.split(',').join('|')})`)
    .replace(/\/\*\*$|\*\*|\*/g, (stars) => ({ '/**': '(?:/.*)?', '**': '.*' })[stars] ?? '[^/]*')
  return new RegExp(`^${source}$`)
}

function namedWithReason(body, file) {
  const parts = file.split('/')
  const names = [file, ...parts.slice(1).map((_, index) => `${parts.slice(0, index + 1).join('/')}/`)]
  return body.split('\n').some((line) => {
    if (!names.some((name) => line.includes(`\`${name}\``))) return false
    return (line.replace(/`[^`]*`/g, '').match(/\p{L}{2,}/gu) ?? []).length >= 3
  })
}

export function check({ files, tree, mayTouch, body }) {
  const listed = mayTouch.map(globToRegExp)
  const inScope = (file) => listed.some((pattern) => pattern.test(file))
  const besideListed = (file) => {
    if (!testFile.test(file)) return false
    const stem = file.replace(testFile, '.')
    return tree.some((other) => other !== file && other.startsWith(stem) && inScope(other))
  }
  return files
    .filter((file) => !inScope(file) && !besideListed(file))
    .filter((file) => !(file === 'package-lock.json' && files.includes('package.json')))
    .filter((file) => !namedWithReason(body, file))
    .map((file) => `${file} is outside the plan section, and the description does not name it with a reason`)
}

export function verdict(pr, plan, files, tree) {
  const { entry, problem } = planEntry(pr.title, pr.body, plan)
  if (problem) return [problem]
  return entry ? check({ files, tree, mayTouch: entry.mayTouch, body: pr.body }) : null
}

if (isMain(import.meta)) {
  const pr = pullRequest()
  const problems = pr && verdict(pr, readPlan(), changedFiles(), trackedFiles())
  if (problems) finish('plan-scope', problems)
  else skip('plan-scope', pr ? 'not a plan pull request' : 'no pull request')
}
