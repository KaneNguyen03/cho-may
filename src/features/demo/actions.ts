'use server'

import { clientAddress, dropSession, keepSession, orResting, sessionHash } from '../../server/auth/actor'
import { enterAs, signOut, startOver, type Answer } from '../../server/data/users'
import type { DemoState } from '../../ui/DemoBar'

export async function demo(_: DemoState, form: FormData): Promise<DemoState> {
  if (!(form instanceof FormData)) return { refused: 'unavailable' }
  const asked = form.get('do')
  const { session, refused } = await orResting<Answer>(async () => {
    const mine = await sessionHash()
    if (asked === 'sign-out') return signOut(mine)
    if (asked !== 'start-over') return enterAs(mine, asked, await clientAddress())
    await startOver(mine)
    return {}
  })
  if (session) await keepSession(session)
  else if (!refused) await dropSession()
  return { refused: refused === 'invalid' ? 'unavailable' : refused }
}
