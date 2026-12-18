import { base, finish, git, head, isMain, planEntry, pullRequest, readPlan, skip } from './lib.mjs'

const fields = ['dependencies', 'devDependencies', 'optionalDependencies', 'peerDependencies']
const exact = /^\d+\.\d+\.\d+(-[\w.]+)?$/
const runOnInstall = /^(pre|post)?(install|prepare)$|^prepublish$/

export function check(before, after, installs) {
  const problems = []
  const had = new Set(fields.flatMap((field) => Object.keys(before[field] ?? {})))
  for (const field of fields)
    for (const [name, version] of Object.entries(after[field] ?? {})) {
      if (!had.has(name) && !installs.includes(name))
        problems.push(`${name} is added, and the plan section does not list it under Installs`)
      if (before[field]?.[name] !== version && !exact.test(version))
        problems.push(`${name} is set to "${version}", which is not one exact version`)
    }
  for (const [name, script] of Object.entries(after.scripts ?? {}))
    if (runOnInstall.test(name) && before.scripts?.[name] !== script)
      problems.push(`the "${name}" script is new or changed, and npm runs it on every install`)
  return problems
}

function manifestAt(commit) {
  try {
    return JSON.parse(git('show', `${commit}:package.json`))
  } catch {
    return {}
  }
}

if (isMain(import.meta)) {
  const pr = pullRequest()
  if (!pr) skip('deps', 'no pull request')
  else {
    const installs = planEntry(pr.title, pr.body, readPlan()).entry?.installs ?? []
    finish('deps', check(manifestAt(git('merge-base', base, head)), manifestAt(head), installs))
  }
}
