import { existsSync, readFileSync } from 'node:fs'
import { matchesGlob } from 'node:path'
import { expect, test } from 'vitest'

const vercel = JSON.parse(readFileSync(new URL('./vercel.json', import.meta.url), 'utf8'))

function deploys(branch) {
  const matching = Object.entries(vercel.git.deploymentEnabled).filter(([pattern]) => matchesGlob(branch, pattern))
  return matching.length === 0 || matching.some(([, enabled]) => enabled)
}

test('only main deploys, whatever the shape of the branch name', () => {
  expect(deploys('main')).toBe(true)
  for (const branch of ['KaneNguyen03/pr6-deploy', 'qa-logs', 'dependabot/npm_and_yarn/next-16.5.4', 'mainline'])
    expect(deploys(branch), branch).toBe(false)
})

test('functions run in Singapore and the build goes through the production script', () => {
  expect(vercel.regions).toEqual(['sin1'])
  expect(vercel.buildCommand).toBe('npm run build:production')
})

test('the scheduler asks for the clean-up route once a day, and that route exists', () => {
  expect(vercel.crons).toEqual([{ path: '/api/cron/cleanup', schedule: expect.stringMatching(/^\d+ \d+ \* \* \*$/) }])
  expect(existsSync(new URL(`./src/app${vercel.crons[0].path}/route.ts`, import.meta.url))).toBe(true)
})
