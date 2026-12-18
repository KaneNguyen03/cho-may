import { finish, isMain, planEntry, pullRequest, readPlan, skip } from './lib.mjs'

const format =
  /^(build|chore|ci|docs|feat|fix|perf|refactor|revert|style|test)(\([a-z0-9][a-z0-9-]*\))?: \S.*$/

export function check(title, body, plan) {
  const problems = []
  if (!format.test(title)) problems.push(`"${title}" is not "type(scope): subject"`)
  const { number, entry, problem } = planEntry(title, body, plan)
  if (problem) problems.push(problem)
  else if (entry && entry.title !== title)
    problems.push(`plan PR ${number} is titled "${entry.title}", not "${title}"`)
  return problems
}

if (isMain(import.meta)) {
  const pr = pullRequest()
  if (pr) finish('pr-title', check(pr.title, pr.body, readPlan()))
  else skip('pr-title', 'no pull request')
}
