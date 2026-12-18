import { base, finish, git, head, planNumber, pullRequest, readPlan, skip } from './lib.mjs'

const fields = ['dependencies', 'devDependencies', 'optionalDependencies', 'peerDependencies']

function names(manifest) {
  return new Set(fields.flatMap((field) => Object.keys(manifest[field] ?? {})))
}

export function check(before, after, installs) {
  const had = names(before)
  return [...names(after)]
    .filter((name) => !had.has(name) && !installs.includes(name))
    .map((name) => `${name} is added, and the plan section does not list it under Installs`)
}

function manifestAt(commit) {
  try {
    return JSON.parse(git('show', `${commit}:package.json`))
  } catch {
    return {}
  }
}

if (import.meta.main) {
  const pr = pullRequest()
  if (!pr) skip('deps', 'no pull request')
  else {
    const plan = readPlan()
    const installs = plan[planNumber(pr.title, pr.body, plan)]?.installs ?? []
    finish('deps', check(manifestAt(git('merge-base', base, head)), manifestAt(head), installs))
  }
}
