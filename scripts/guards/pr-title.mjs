import { finish, planNumber, pullRequest, readPlan, skip } from './lib.mjs'

const format =
  /^(build|chore|ci|docs|feat|fix|perf|refactor|revert|style|test)(\([a-z0-9][a-z0-9-]*\))?: \S.*$/

export function check(title, body, plan) {
  const problems = []
  if (!format.test(title)) problems.push(`"${title}" is not "type(scope): subject"`)
  const number = planNumber(title, body, plan)
  if (number === undefined) return problems
  if (!plan[number]) problems.push(`the plan has no PR ${number}`)
  else if (plan[number].title !== title)
    problems.push(`plan PR ${number} is titled "${plan[number].title}", not "${title}"`)
  return problems
}

if (import.meta.main) {
  const pr = pullRequest()
  if (pr) finish('pr-title', check(pr.title, pr.body, readPlan()))
  else skip('pr-title', 'no pull request')
}
