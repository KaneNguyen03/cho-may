import { redirect } from 'next/navigation'
import { afterEach, expect, test, vi } from 'vitest'
import { orResting } from './actor'

afterEach(() => void vi.restoreAllMocks())

test('a failure is answered as "resting" and logged by its cause alone, without the statement or its values', async () => {
  const log = vi.spyOn(console, 'error').mockImplementation(() => {})
  const failed = new Error('Failed query: select 1 from users where email = $1\nparams: rieng@chomay.example', { cause: new Error('connect ECONNREFUSED 127.0.0.1:9') })
  const answer = await orResting(async () => {
    throw failed
  })
  expect(answer).toEqual({ refused: 'resting', session: undefined })
  expect(log.mock.calls).toEqual([['demo: resting, because connect ECONNREFUSED 127.0.0.1:9']])
})

test('what Next.js throws to steer a render or an action is not a failure and passes through', async () => {
  const log = vi.spyOn(console, 'error').mockImplementation(() => {})
  await expect(orResting(async () => redirect('/vi'))).rejects.toMatchObject({ digest: expect.stringMatching(/^NEXT_REDIRECT/) })
  expect(log).not.toHaveBeenCalled()
})

test('a call that works is answered as it is', async () => {
  expect(await orResting(async () => ({ session: undefined, refused: 'taken' }))).toEqual({ session: undefined, refused: 'taken' })
})
